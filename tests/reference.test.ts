import { describe, expect, it } from "vitest";
import { HeadlessHost } from "../src/interpreter/host";
import { parseScript } from "../src/interpreter/parser";
import { Runner } from "../src/interpreter/runner";
import { REFERENCE, missingFunctionEntries, referenceText } from "../src/interpreter/reference";
import { HyperTalkError } from "../src/interpreter/values";
import { allocId, makeButton, makeField, newStack } from "../src/model/types";

function stackFor(script: string) {
  const stack = newStack("Reference test");
  stack.cards[0]!.name = "Start";
  for (const n of ["Next", "End"]) stack.cards.push({ id: allocId(stack), name: n, script: "", background: 1, parts: [], fieldText: {} });
  const button = makeButton(allocId(stack), "OK", { x: 10, y: 10, w: 50, h: 20 }, script);
  stack.cards[0]!.parts.push(makeField(allocId(stack), "Notes", { x: 10, y: 40, w: 100, h: 40 }), button);
  return { stack, btn: { type: "part" as const, id: button.id, layer: "card" as const, owner: stack.cards[0]!.id } };
}

describe("Language_Reference (9.3)", () => {
  it("has an entry for every built-in function (9.1, 9.6)", () => {
    expect(missingFunctionEntries()).toEqual([]);
  });

  it("gives every entry a syntax, a description and an example", () => {
    for (const r of REFERENCE) {
      expect(r.syntax.length, r.name).toBeGreaterThan(0);
      expect(r.text.length, r.name).toBeGreaterThan(0);
      expect(r.example.length, r.name).toBeGreaterThan(0);
    }
  });

  for (const r of REFERENCE) {
    it(`example for "${r.name}" parses and runs`, async () => {
      const full = /^(on|function) /.test(r.example) ? r.example : `on mouseUp\n${r.example.split("\n").map((l) => "  " + l).join("\n")}\nend mouseUp`;
      const parsed = parseScript(full);
      expect(parsed.ok ? "" : parsed.errors[0]!.message).toBe("");
      if (!/^function /.test(full)) {
        const { stack, btn } = stackFor(full.startsWith("on mouseUp") ? full : "");
        // handlers other than mouseUp live on the button too, and get sent explicitly
        if (!full.startsWith("on mouseUp")) stack.cards[0]!.parts.find((p) => p.kind === "button")!.script = full;
        const runner = new Runner(stack, new HeadlessHost());
        const name = /^on (\w+)/.exec(full)?.[1] ?? "mouseUp";
        try {
          await runner.run(name, btn);
        } catch (e) {
          throw new Error(e instanceof HyperTalkError ? `${e.message} (line ${e.line})` : String(e));
        }
      }
    });
  }

  it("renders as text for the AI prompt", () => {
    const t = referenceText();
    expect(t).toContain("COMMAND put:");
    expect(t.length).toBeLessThan(40000);
  });
});
