import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { validateStack } from "../src/validator/validate";
import { loadStack, loadStackText, saveStackText } from "../src/model/schema";
import { allocId, makeButton, makeField, makeGraphic, newStack, type Stack } from "../src/model/types";

function withButton(script: string, cardScript = ""): Stack {
  const s = newStack("T");
  s.cards[0]!.name = "Start";
  s.cards[0]!.script = cardScript;
  s.cards[0]!.parts.push(makeField(allocId(s), "Score", { x: 5, y: 5, w: 80, h: 20 }, "0"), makeButton(allocId(s), "Go", { x: 5, y: 40, w: 60, h: 20 }, script));
  s.cards.push({ id: allocId(s), name: "Two", script: "", background: 1, parts: [], fieldText: {} });
  return s;
}

describe("validator", () => {
  it("accepts a good stack", async () => {
    const r = await validateStack(withButton("on mouseUp\n  -- go to the next card\n  go to next card\nend mouseUp"), { aiLimits: true });
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it("rejects syntax errors with the object and line", async () => {
    const r = await validateStack(withButton("on mouseUp\n  go to next card"));
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ kind: "syntax", where: 'button "Go" on card "Start"' });
  });

  it("rejects commands that do not exist", async () => {
    const r = await validateStack(withButton("on mouseUp\n  teleport home\nend mouseUp"));
    expect(r.issues[0]!.kind).toBe("unknown");
  });

  it("rejects references to missing objects", async () => {
    const r = await validateStack(withButton('on mouseUp\n  put 1 into field "Scoer"\n  go to card "Nowhere"\nend mouseUp'));
    expect(r.issues.map((i) => i.kind)).toEqual(["reference", "reference"]);
  });

  it("finds runtime errors by clicking every button", async () => {
    const r = await validateStack(withButton('on mouseUp\n  add 1 to field "Score"\n  put "x" into n\n  add 1 to n\nend mouseUp'));
    expect(r.issues[0]!.kind).toBe("runtime");
    expect(r.issues[0]!.message).toContain("isn't a number");
  });

  it("finds loops that never end", async () => {
    const r = await validateStack(withButton("on mouseUp\n  repeat forever\n    put 1 into x\n  end repeat\nend mouseUp"));
    expect(r.ok).toBe(false);
    expect(r.issues[0]!.message).toContain("too long");
  });

  it("enforces the AI style limits", async () => {
    const r = await validateStack(withButton("on mouseUp\n  go to next card\nend mouseUp"), { aiLimits: true });
    expect(r.issues[0]!.kind).toBe("style");
  });

  it("does not change the stack it checks", async () => {
    const s = withButton("on mouseUp\n  -- count\n  add 1 to field \"Score\"\nend mouseUp");
    const before = JSON.stringify(s);
    await validateStack(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

const rectArb = fc.record({ x: fc.integer({ min: 0, max: 400 }), y: fc.integer({ min: 0, max: 300 }), w: fc.integer({ min: 5, max: 100 }), h: fc.integer({ min: 5, max: 100 }) });
const textArb = fc.string({ maxLength: 30 });

const stackArb: fc.Arbitrary<Stack> = fc
  .record({ name: textArb, script: textArb, cards: fc.array(fc.record({ name: textArb, script: textArb, parts: fc.array(fc.tuple(fc.constantFrom("button", "field", "graphic"), textArb, textArb, rectArb), { maxLength: 4 }), ft: textArb }), { minLength: 1, maxLength: 4 }) })
  .map(({ name, script, cards }) => {
    const s = newStack(name || "Untitled");
    s.script = script;
    s.cards = [];
    for (const c of cards) {
      const parts = c.parts.map(([kind, pname, pscript, rect]) => (kind === "button" ? makeButton(allocId(s), pname, rect, pscript) : kind === "field" ? makeField(allocId(s), pname, rect, pscript) : makeGraphic(allocId(s), "oval", rect)));
      const card = { id: allocId(s), name: c.name, script: c.script, background: 1, parts, fieldText: {} as Record<string, string> };
      s.cards.push(card);
    }
    s.backgrounds[0]!.parts.push(makeField(allocId(s), "bgfield", { x: 1, y: 1, w: 10, h: 10 }));
    return s;
  });

describe("stack format", () => {
  it("saving and loading gives an equal stack (10.9)", () => {
    fc.assert(
      fc.property(stackArb, (s) => {
        const back = loadStackText(saveStackText(s));
        expect(back.ok).toBe(true);
        if (back.ok) expect(back.stack).toEqual(s);
      }),
      { numRuns: 100 },
    );
  });

  it("refuses newer formats and leaves a clear reason (10.10)", () => {
    const s = JSON.parse(saveStackText(newStack("x")));
    s.format = 99;
    const r = loadStack(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("newer version");
  });

  it("refuses broken data", () => {
    expect(loadStackText("not json").ok).toBe(false);
    expect(loadStack({ format: 1, backgrounds: [], cards: [] }).ok).toBe(false);
    const s = JSON.parse(saveStackText(newStack("x")));
    s.cards[0].background = 77;
    expect(loadStack(s).ok).toBe(false);
  });
});
