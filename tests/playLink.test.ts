import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { MAX_PLAY_CHARS, PLAY_PREFIX, createPlayLink, decodePlayData, encodePlayData, isPlayHash, readPlayLink } from "../src/export/playLink";
import { SAMPLES } from "../src/samples";
import { allocId, makeButton, makeField, newStack } from "../src/model/types";
import { saveStackText } from "../src/model/schema";

const BASE = "https://stackyard.test/";
const FORBIDDEN = /undefined|\bnull\b|NaN|exception|stack trace|TypeError|\[object|Infinity/i;

function stackWithText(name: string, text: string) {
  const stack = newStack(name || "x");
  stack.cards[0]!.parts.push(makeField(allocId(stack), "Note", { x: 10, y: 10, w: 200, h: 40 }, text));
  return stack;
}

describe("play links (32)", () => {
  it("carry the stack after the # and nothing else", async () => {
    const r = await createPlayLink(stackWithText("Hi", "hello"), BASE + "?x=1#old");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.url.startsWith(BASE + "?x=1" + PLAY_PREFIX)).toBe(true);
    expect(r.url.split("#").length).toBe(2);
    expect(r.chars).toBeLessThanOrEqual(MAX_PLAY_CHARS);
    expect(r.url.length).toBe((BASE + "?x=1").length + PLAY_PREFIX.length + r.chars);
    expect(isPlayHash("#" + r.url.split("#")[1])).toBe(true);
  });

  it("round-trips any stack text through the link (property, 32.1 and 32.2)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "binary", maxLength: 80 }), fc.string({ unit: "binary", maxLength: 300 }), async (name, text) => {
        const stack = stackWithText(name, text);
        const link = await createPlayLink(stack, BASE);
        expect(link.ok).toBe(true);
        if (!link.ok) return;
        const back = await readPlayLink("#" + link.url.split("#")[1]);
        expect(back.ok && back.stack).toEqual(JSON.parse(saveStackText(stack)));
      }),
      { numRuns: 60 },
    );
  }, 30_000); // about 1 s alone; it took 7.8 s once while all 24 test files ran together, over the 5 s default

  it("round-trips the packed data itself, byte for byte (property)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "binary", maxLength: 500 }), async (text) => {
        const stack = stackWithText("t", text);
        const data = await encodePlayData(stack);
        expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(await decodePlayData(data)).toBe(saveStackText(stack));
      }),
      { numRuns: 60 },
    );
  });

  it("makes links for the samples that fit, and explains the ones that don't", async () => {
    for (const s of SAMPLES) {
      const stack = s.build();
      const r = await createPlayLink(stack, BASE);
      if (r.ok) {
        expect(r.chars).toBeLessThanOrEqual(MAX_PLAY_CHARS);
        const back = await readPlayLink("#" + r.url.split("#")[1]);
        expect(back.ok && back.stack).toEqual(JSON.parse(saveStackText(stack)));
      } else {
        expect(r.message).toContain("Export as one file");
      }
    }
  });

  it("says a stack is too big and points to file export (32.3)", async () => {
    // random-looking text does not compress
    let seed = 12345;
    const next = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0), seed >>> 16);
    const noise = Array.from({ length: 12000 }, () => String.fromCharCode(33 + (next() % 90))).join("");
    const r = await createPlayLink(stackWithText("Big", noise), BASE);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.message).toContain("too big for a play link");
    expect(r.message).toContain("8,000");
    expect(r.message).toContain("File > Export as one file");
    expect(r.message).not.toMatch(FORBIDDEN);
  });

  it("will not make a link for a stack the Validator rejects", async () => {
    const stack = stackWithText("Broken", "x");
    stack.cards[0]!.script = "on openCard\n  teleport home\nend openCard";
    const r = await createPlayLink(stack, BASE);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("teleport");
  });
});

describe("opening a play link treats the data as untrusted (32.2)", () => {
  const refuse = async (hash: string) => {
    const r = await readPlayLink(hash);
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("should have been refused");
    expect(r.error).not.toMatch(FORBIDDEN);
    expect(r.error.length).toBeGreaterThan(10);
    return r.error;
  };

  it("refuses empty, damaged and cut-off data in plain words", async () => {
    await refuse("#play=");
    await refuse("#other=abc");
    await refuse(PLAY_PREFIX + "not base64 at all!");
    await refuse(PLAY_PREFIX + "AAAA"); // valid text, but not packed data
    const data = await encodePlayData(stackWithText("x", "hello hello hello"));
    expect(await refuse(PLAY_PREFIX + data.slice(0, data.length - 6))).toContain("damaged");
    await refuse(PLAY_PREFIX + "a"); // impossible length
  });

  it("refuses data that unpacks to something that is not a stack", async () => {
    const wrap = async (json: string) => {
      const cs = new CompressionStream("deflate-raw");
      const w = cs.writable.getWriter();
      void w.write(new TextEncoder().encode(json)).then(() => w.close());
      const chunks: Uint8Array[] = [];
      const rd = cs.readable.getReader();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        chunks.push(value);
      }
      return PLAY_PREFIX + Buffer.concat(chunks).toString("base64url");
    };
    await refuse(await wrap("hello"));
    await refuse(await wrap('{"cards": 5}'));
    await refuse(await wrap('{"format": 99, "name": "x"}'));
    await refuse(await wrap("[]"));
  });

  it("runs the Validator before opening, and names the problem", async () => {
    const stack = stackWithText("Sneaky", "x");
    stack.cards[0]!.parts.push({ ...makeButton(allocId(stack), "Go", { x: 10, y: 80, w: 90, h: 30 }), script: "on mouseUp\n  -- go\n  open url \"https://example.com\"\nend mouseUp" });
    const err = await refuse(PLAY_PREFIX + (await encodePlayData(stack)));
    expect(err).toContain("did not open");
    expect(err).toContain('button "Go"');
  });

  it("stops unpacking data that would grow far too big", async () => {
    const cs = new CompressionStream("deflate-raw");
    const w = cs.writable.getWriter();
    void w.write(new Uint8Array(40 * 1024 * 1024)).then(() => w.close());
    const chunks: Uint8Array[] = [];
    const rd = cs.readable.getReader();
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      chunks.push(value);
    }
    const data = Buffer.concat(chunks).toString("base64url");
    await expect(decodePlayData(data)).rejects.toThrow();
    await refuse(PLAY_PREFIX + data); // also longer than the 8,000-character limit
  });

  it("refuses links longer than the limit", async () => {
    expect(await refuse(PLAY_PREFIX + "A".repeat(MAX_PLAY_CHARS + 1))).toContain("8,000");
  });
});
