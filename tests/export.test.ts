import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buildStackFile, extractStackJson, safeFileName } from "../src/export/exportFile";
import { importStackText } from "../src/export/importFile";
import { HeadlessHost } from "../src/interpreter/host";
import { Runner } from "../src/interpreter/runner";
import { HyperTalkError } from "../src/interpreter/values";
import { SAMPLES } from "../src/samples";
import { allocId, makeButton, makeField, newStack } from "../src/model/types";

describe("export and import (26.4)", () => {
  it("every sample survives export and import unchanged", async () => {
    for (const s of SAMPLES) {
      const stack = s.build();
      const html = await buildStackFile(stack, "/* player */", "body{}", "notices");
      const back = importStackText(html);
      expect(back.ok).toBe(true);
      if (back.ok) expect(back.stack).toEqual(stack);
    }
  });

  it("hostile text cannot break out of the data tag", async () => {
    const stack = newStack('</script><script>alert(1)</script> <!-- "x"');
    stack.script = "\u2028 </ScRiPt> <!--";
    stack.cards[0]!.parts.push(makeField(allocId(stack), "f", { x: 1, y: 1, w: 10, h: 10 }, "</script><img src=x onerror=alert(1)>"));
    const html = await buildStackFile(stack, "/* player */", "", "n");
    expect(html.match(/<script/g)!.length).toBe(2); // the data tag and the player, nothing else
    expect(html).not.toContain("</script><script>alert");
    const back = importStackText(html);
    expect(back.ok && back.stack).toEqual(stack);
  });

  it("any stack text round-trips through a file (property)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 60 }), fc.string({ maxLength: 60 }), async (name, text) => {
        const stack = newStack(name || "x");
        stack.cards[0]!.parts.push(makeField(allocId(stack), "f", { x: 1, y: 1, w: 10, h: 10 }, text));
        const back = importStackText(await buildStackFile(stack, "p", "", "n"));
        expect(back.ok && back.stack).toEqual(stack);
      }),
      { numRuns: 60 },
    );
  });

  it("includes a content security policy that blocks the network", async () => {
    const html = await buildStackFile(newStack("x"), "player();", "", "n");
    expect(html).toMatch(/default-src 'none'/);
    expect(html).toMatch(/connect-src 'none'/);
    expect(html).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/);
  });

  it("rejects things that are not stacks, and never runs them", () => {
    expect(importStackText("<html><script>alert(1)</script></html>").ok).toBe(false);
    expect(importStackText("{").ok).toBe(false);
    expect(extractStackJson("nothing here")).toBeNull();
  });

  it("makes safe file names", () => {
    expect(safeFileName('a/b\\c:d*e?"f<g>h|i')).toBe("abcdefghi");
    expect(safeFileName("...")).toBe("stack");
    expect(safeFileName("   ")).toBe("stack");
  });
});

describe("error messages are plain English (16.3)", () => {
  const FORBIDDEN = /undefined|\bnull\b|NaN|exception|stack trace|TypeError|ReferenceError|\[object|Infinity/i;
  const SCRIPTS = [
    'put "a" + 1 into x',
    "put 1 / 0 into x",
    "put nothingYet into x",
    "frobnicate",
    'go to card "nope" ',
    'put 1 into field "missing"',
    "set the foo of me to 3",
    'play "nosuchsound"',
    "put the foo into x",
    'put random("x") into y',
    "put sqrt(-1) into y",
    "put item x of 3 into y",
    "if 3 then beep",
    "add 1 to q",
    'put length() into y',
    "repeat with i = a to 3\nend repeat",
    "put missingFn(3) into y",
    'send "x" to button "none"',
    "set the itemDelimiter to \"ab\"",
    "put the number of cards of card into y",
  ];
  for (const body of SCRIPTS) {
    it(`"${body.split("\n")[0]}"`, async () => {
      const stack = newStack("t");
      const button = makeButton(allocId(stack), "b", { x: 1, y: 1, w: 20, h: 20 }, `on mouseUp\n${body}\nend mouseUp`);
      stack.cards[0]!.parts.push(button);
      const runner = new Runner(stack, new HeadlessHost());
      try {
        await runner.run("mouseUp", { type: "part", id: button.id, layer: "card", owner: stack.cards[0]!.id });
      } catch (e) {
        expect(e).toBeInstanceOf(HyperTalkError);
        expect((e as Error).message).not.toMatch(FORBIDDEN);
        expect((e as Error).message.length).toBeGreaterThan(5);
      }
    });
  }
});
