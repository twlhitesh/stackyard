import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ToolFail } from "../mcp/errors";
import { fileBase } from "../mcp/names";
import { StackStore } from "../mcp/store";
import { loadStackText } from "../src/model/schema";
import { newStack, type Stack } from "../src/model/types";
import { quizContent, startHarness, type Harness } from "./mcp-helpers";

const snapshotDir = async (dir: string): Promise<string> => {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  return JSON.stringify(await Promise.all(files.map(async (f) => [f, await readFile(path.join(dir, f), "utf8")])));
};

function allIds(s: Stack): number[] {
  return [...s.backgrounds.flatMap((b) => [b.id, ...b.parts.map((p) => p.id)]), ...s.cards.flatMap((c) => [c.id, ...c.parts.map((p) => p.id)])];
}

describe("path safety", () => {
  const nasty = fc.oneof(
    fc.string({ maxLength: 40 }),
    fc.string({ unit: "binary", maxLength: 40 }),
    fc.constantFrom("..", "../..", "a/../b", "CON", "nul.txt", "COM1", "c:\\x", "x.", " . ", "\u0000", "a".repeat(300), "stack.json", ".json"),
  );
  it("any name either fails with a message or touches one file directly inside the folder", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "stackyard-path-"));
    try {
      const store = new StackStore(dir, path.join(dir, "exports"));
      await fc.assert(
        fc.asyncProperty(nasty, async (title) => {
          const base = fileBase(title);
          if (base !== "") {
            expect(base).not.toMatch(/[\\/:*?"<>|\u0000-\u001f]/);
            expect(path.dirname(path.join(dir, `${base}.json`))).toBe(dir);
          }
          try {
            const made = await store.create(title, newStack);
            expect(path.dirname(made.file)).toBe(dir);
          } catch (e) {
            expect(e).toBeInstanceOf(ToolFail);
          }
          try {
            await store.load(title);
          } catch (e) {
            expect(e).toBeInstanceOf(ToolFail);
          }
          expect((await readdir(dir)).every((f) => f.endsWith(".json"))).toBe(true);
        }),
        { numRuns: 150 },
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

const STACKS = ["A", "B", "a", "Zed Q"];
const SCRIPTS = ["", "on mouseUp\n  -- ok\n  beep\nend mouseUp", "on mouseUp\n  go to\nend mouseUp", "on openCard\n  put 1 into x\nend openCard", "end end"];
const CARD_REFS = ["Question", "End", "card 1", "card 2", "card 99", "background", "Nope"];
const partArb = fc.record(
  { type: fc.constantFrom("button", "field", "shape", "banana"), name: fc.string({ maxLength: 10 }), x: fc.integer({ min: -50, max: 600 }), w: fc.integer({ min: 0, max: 900 }), style: fc.constantFrom("roundRect", "fancy", "scrolling"), script: fc.constantFrom(...SCRIPTS) },
  { requiredKeys: ["type"] },
);
const objectArb = fc.oneof(
  fc.constant({ kind: "stack" }),
  fc.constant({ kind: "background" }),
  fc.record({ kind: fc.constant("card"), card: fc.constantFrom(...CARD_REFS) }),
  fc.record({ kind: fc.constant("part"), card: fc.constantFrom(...CARD_REFS), part: fc.constantFrom("Answer", "Check", "part 1", "nothing") }),
);
const opArb = fc.oneof(
  fc.record({ op: fc.constant("addCard"), card: fc.record({ name: fc.string({ maxLength: 8 }), script: fc.constantFrom(...SCRIPTS) }) }),
  fc.record({ op: fc.constant("removeCard"), card: fc.constantFrom(...CARD_REFS) }),
  fc.record({ op: fc.constant("addPart"), card: fc.constantFrom(...CARD_REFS), part: partArb }),
  fc.record({ op: fc.constant("updateScript"), target: fc.oneof(fc.constant({ stack: true }), fc.record({ card: fc.constantFrom(...CARD_REFS) })), script: fc.constantFrom(...SCRIPTS) }),
  fc.record({ op: fc.constant("nonsense") }),
);
const callArb: fc.Arbitrary<[string, Record<string, unknown>]> = fc.oneof(
  fc.tuple(fc.constant("create_stack"), fc.record({ name: fc.oneof(fc.constantFrom(...STACKS), fc.string({ maxLength: 8 })), content: fc.constant(quizContent) }, { requiredKeys: ["name"] })),
  fc.tuple(fc.constant("add_card"), fc.record({ stack: fc.constantFrom(...STACKS), name: fc.string({ maxLength: 8 }), after: fc.constantFrom(...CARD_REFS), script: fc.constantFrom(...SCRIPTS), parts: fc.array(partArb, { maxLength: 3 }) }, { requiredKeys: ["stack"] })),
  fc.tuple(fc.constant("add_part"), fc.record({ stack: fc.constantFrom(...STACKS), card: fc.constantFrom(...CARD_REFS), part: partArb })),
  fc.tuple(fc.constant("set_script"), fc.record({ stack: fc.constantFrom(...STACKS), object: objectArb, script: fc.constantFrom(...SCRIPTS) })),
  fc.tuple(fc.constant("apply_changes"), fc.record({ stack: fc.constantFrom(...STACKS), ops: fc.array(opArb, { minLength: 1, maxLength: 4 }) })),
) as fc.Arbitrary<[string, Record<string, unknown>]>;

describe("random edit sequences", () => {
  it("keep every file loadable with unique ids, and a failed call changes no byte", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(callArb, { minLength: 1, maxLength: 10 }), async (calls) => {
        const h = await startHarness();
        try {
          for (const [tool, args] of calls) {
            const before = await snapshotDir(h.dir);
            const r = await h.call(tool, args);
            if (r.isError) expect(await snapshotDir(h.dir)).toBe(before);
            for (const f of (await readdir(h.dir)).filter((n) => n.endsWith(".json"))) {
              const loaded = loadStackText(await readFile(path.join(h.dir, f), "utf8"));
              expect(loaded.ok).toBe(true);
              if (!loaded.ok) continue;
              const ids = allIds(loaded.stack);
              expect(new Set(ids).size).toBe(ids.length);
              expect(loaded.stack.nextId).toBeGreaterThan(Math.max(...ids));
            }
          }
        } finally {
          await h.close();
        }
      }),
      { numRuns: 25 },
    );
  }, 120_000);
});

describe("run tools never write", () => {
  const statements = ["put \"x\" into field \"Answer\"", "put 1 + 1 into n", "beep 2", "play \"boing\"", "answer \"hello\"", "go to card 2", "go to", "put into", "nonsense words here", "repeat 3 times\nadd 1 to n\nend repeat", "put 0 into n\nrepeat forever\nadd 1 to n\nend repeat", "set the name of field \"Answer\" to \"zzz\""];
  it("leaves every file byte for byte the same after send_message, press_button and run_script", async () => {
    const h: Harness = await startHarness();
    try {
      await h.call("create_stack", { name: "Quiz", content: quizContent });
      const before = await snapshotDir(h.dir);
      await fc.assert(
        fc.asyncProperty(fc.array(fc.constantFrom(...statements), { minLength: 1, maxLength: 4 }), async (lines) => {
          const script = lines.join("\n");
          await h.call("run_script", { stack: "Quiz", script });
          await h.call("send_message", { stack: "Quiz", message: "openCard" });
          await h.call("press_button", { stack: "Quiz", button: "Check" });
          expect(await snapshotDir(h.dir)).toBe(before);
          expect((await readdir(h.dir)).sort()).toEqual(["Quiz.json"]);
        }),
        { numRuns: 20 },
      );
    } finally {
      await h.close();
    }
  }, 120_000);

  it("gives the same report for the same script twice", async () => {
    const h = await startHarness();
    try {
      await h.call("create_stack", { name: "Quiz", content: quizContent });
      await fc.assert(
        fc.asyncProperty(fc.array(fc.constantFrom(...statements.filter((s) => !s.includes("forever"))), { minLength: 1, maxLength: 4 }), async (lines) => {
          const script = lines.join("\n");
          expect((await h.call("run_script", { stack: "Quiz", script })).text).toBe((await h.call("run_script", { stack: "Quiz", script })).text);
        }),
        { numRuns: 20 },
      );
    } finally {
      await h.close();
    }
  }, 120_000);
});
