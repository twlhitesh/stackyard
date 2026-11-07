import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { applyChanges } from "../src/ai/changes";
import { AiFormatError } from "../src/ai/format";
import { Workspace } from "../src/app/store";
import { makeButton, makeField, makeGraphic, newStack, type Part, type Stack } from "../src/model/types";
import { loadStackText, saveStackText } from "../src/model/schema";

// Requirements 19.4 and 19.5 (and the undo half of 17.3 for a Change_Set).

const word = fc.string({ minLength: 0, maxLength: 20 });

/** A stack with unique card and part names, so every part can be named by a change set. */
const stackArb: fc.Arbitrary<Stack> = fc
  .record({
    cards: fc.integer({ min: 1, max: 4 }),
    perCard: fc.array(fc.array(fc.constantFrom("button", "field", "graphic"), { maxLength: 5 }), { minLength: 4, maxLength: 4 }),
    bgParts: fc.array(fc.constantFrom("button", "field"), { maxLength: 3 }),
    texts: fc.array(word, { minLength: 30, maxLength: 30 }),
    scripts: fc.array(word, { minLength: 30, maxLength: 30 }),
  })
  .map(({ cards, perCard, bgParts, texts, scripts }) => {
    const s = newStack("Generated");
    s.script = scripts[0]!;
    s.backgrounds[0]!.script = scripts[1]!;
    let n = 2;
    const mk = (kind: string, label: string): Part => {
      const r = { x: 10 + n, y: 10 + n, w: 80, h: 24 };
      const id = s.nextId++;
      if (kind === "button") return makeButton(id, label, r, scripts[n++ % 30]);
      if (kind === "field") return makeField(id, label, r, texts[n++ % 30]);
      n++;
      const g = makeGraphic(id, "rect", r);
      g.name = label; // graphics have no name in the editor, but a name makes them addressable here
      return g;
    };
    bgParts.forEach((k, i) => s.backgrounds[0]!.parts.push(mk(k, `bg${i}`)));
    s.cards = [];
    for (let c = 0; c < cards; c++) {
      s.cards.push({ id: s.nextId++, name: `Card${c}`, script: scripts[n++ % 30]!, background: 1, parts: [], fieldText: {} });
      perCard[c]!.forEach((k, i) => {
        const p = mk(k, `p${c}_${i}`);
        s.cards[c]!.parts.push(p);
      });
    }
    return s;
  });

/** Every part in the stack with where it lives, in order. */
function allParts(s: Stack): { holder: string; part: Part }[] {
  return [...s.backgrounds.map((b) => ({ h: "bg", parts: b.parts })), ...s.cards.map((c) => ({ h: `card${c.id}`, parts: c.parts }))].flatMap((x) => x.parts.map((part) => ({ holder: x.h, part })));
}
const holderRef = (s: Stack, partId: number): { card: string } | null => {
  const c = s.cards.find((x) => x.parts.some((p) => p.id === partId));
  return c ? { card: c.name } : s.backgrounds[0]!.parts.some((p) => p.id === partId) ? { card: "background" } : null;
};

/** One operation on a chosen existing part. `pick` is reduced modulo the number of candidates. */
type Pick = { pick: number; kind: "move" | "rename" | "script" | "text" | "remove" | "hide"; n: number; s: string };
const pickArb: fc.Arbitrary<Pick> = fc.record({
  pick: fc.nat(1000),
  kind: fc.constantFrom("move", "rename", "script", "text", "remove", "hide"),
  n: fc.integer({ min: 0, max: 400 }),
  s: fc.string({ minLength: 1, maxLength: 15 }),
});

function opsFor(stack: Stack, picks: Pick[]): { ops: unknown[]; named: Set<number>; removed: Set<number> } | null {
  const candidates = [...stack.backgrounds[0]!.parts, ...stack.cards.flatMap((c) => c.parts)];
  if (candidates.length === 0) return null;
  const named = new Set<number>();
  const removed = new Set<number>();
  const ops: unknown[] = [];
  for (const p of picks) {
    const part = candidates[p.pick % candidates.length]!;
    if (named.has(part.id)) continue; // one operation per part keeps the sequence valid
    const holder = holderRef(stack, part.id)!;
    const card = holder.card;
    const ref = part.name;
    if (p.kind === "move") ops.push({ op: "updatePart", card, part: ref, set: { x: p.n, y: p.n } });
    else if (p.kind === "hide") ops.push({ op: "updatePart", card, part: ref, set: { visible: false } });
    else if (p.kind === "rename") ops.push({ op: "updatePart", card, part: ref, set: { name: part.name } }); // same name keeps later lookups valid
    else if (p.kind === "script") ops.push({ op: "updateScript", target: { card, part: ref }, script: p.s });
    else if (p.kind === "text") {
      if (part.kind !== "field") continue;
      ops.push({ op: "setText", card, part: ref, text: p.s });
    } else {
      ops.push({ op: "removePart", card, part: ref });
      removed.add(part.id);
    }
    named.add(part.id);
  }
  return ops.length ? { ops, named, removed } : null;
}

const clone = <T>(x: T): T => structuredClone(x);

describe("applyChanges: objects the change set does not name stay equal (19.4)", () => {
  it("leaves every un-named part, every card and the scripts of the stack and background as they were", () => {
    fc.assert(
      fc.property(stackArb, fc.array(pickArb, { minLength: 1, maxLength: 12 }), (stack, picks) => {
        const built = opsFor(stack, picks);
        fc.pre(built !== null);
        const { ops, named, removed } = built!;
        const before = clone(stack);
        const { stack: after } = applyChanges(stack, { ops });

        // stack-level things no op names
        expect(after.name).toBe(before.name);
        expect(after.script).toBe(before.script);
        expect(after.backgrounds[0]!.script).toBe(before.backgrounds[0]!.script);
        expect(after.cards.map((c) => [c.id, c.name, c.script, c.background, c.fieldText])).toEqual(before.cards.map((c) => [c.id, c.name, c.script, c.background, c.fieldText]));

        // un-named parts are deep-equal and keep their order inside their holder
        const survivors = (s: Stack) => allParts(s).filter((x) => !named.has(x.part.id));
        expect(survivors(after)).toEqual(survivors(before));
        // named parts that were not removed are still there, and removed ones are gone
        const ids = new Set(allParts(after).map((x) => x.part.id));
        for (const id of named) expect(ids.has(id)).toBe(!removed.has(id));
        // nothing new appeared
        expect(ids.size).toBe(allParts(before).length - removed.size);
      }),
      { numRuns: 200 },
    );
  });

  it("changes only what each operation says, and nothing else about the named part", () => {
    fc.assert(
      fc.property(stackArb, fc.nat(1000), fc.integer({ min: 0, max: 300 }), word, (stack, pick, n, script) => {
        const parts = allParts(stack);
        fc.pre(parts.length > 0);
        const target = parts[pick % parts.length]!.part;
        const card = holderRef(stack, target.id)!.card;
        const expected = clone(stack);
        const exp = allParts(expected).find((x) => x.part.id === target.id)!.part;
        exp.rect.x = n;
        exp.script = script;
        const { stack: after, entries } = applyChanges(stack, {
          ops: [
            { op: "updatePart", card, part: target.name, set: { x: n } },
            { op: "updateScript", target: { card, part: target.name }, script },
          ],
        });
        expect(after).toEqual(expected);
        expect(entries.length).toBe(2);
      }),
      { numRuns: 150 },
    );
  });

  it("adding a card or a part keeps everything that was already there", () => {
    fc.assert(
      fc.property(stackArb, word, (stack, name) => {
        const before = clone(stack);
        const { stack: after } = applyChanges(stack, {
          ops: [
            { op: "addCard", card: { name: `New ${name}`, parts: [{ type: "button", name: "B", script: "on mouseUp\n  -- nothing\nend mouseUp" }] } },
            { op: "addPart", card: "background", part: { type: "field", name: "F", text: name } },
          ],
        });
        // before's cards are a prefix-preserving subsequence: the old ones are unchanged
        for (const old of before.cards) expect(after.cards.find((c) => c.id === old.id)).toEqual(old);
        expect(after.backgrounds[0]!.parts.slice(0, before.backgrounds[0]!.parts.length)).toEqual(before.backgrounds[0]!.parts);
        expect(after.cards.length).toBe(before.cards.length + 1);
        // new ids come from the counter and are never reused
        const oldIds = new Set(allParts(before).map((x) => x.part.id).concat(before.cards.map((c) => c.id)));
        for (const c of after.cards) if (!oldIds.has(c.id)) expect(c.id).toBeGreaterThanOrEqual(before.nextId);
        expect(after.nextId).toBeGreaterThan(before.nextId);
      }),
      { numRuns: 100 },
    );
  });

  it("lists the text of every field it changes, and no other field (19.6)", () => {
    fc.assert(
      fc.property(stackArb, fc.nat(1000), fc.string({ minLength: 1, maxLength: 10 }), (stack, pick, text) => {
        const fields = allParts(stack).filter((x) => x.part.kind === "field");
        fc.pre(fields.length > 0);
        const f = fields[pick % fields.length]!.part;
        const card = holderRef(stack, f.id)!.card;
        const { textChanges } = applyChanges(stack, { ops: [{ op: "setText", card, part: f.name, text }] });
        expect(textChanges.map((e) => e.partId)).toEqual([f.id]);
        expect(textChanges[0]!.newText).toBe(text);
        expect(textChanges[0]!.oldText).toBe((f as { text: string }).text);
      }),
      { numRuns: 100 },
    );
  });
});

describe("applyChanges: no side effects on the original, and failures change nothing", () => {
  it("never mutates the stack it was given, whether it succeeds or throws", () => {
    fc.assert(
      fc.property(stackArb, fc.array(pickArb, { minLength: 1, maxLength: 12 }), fc.boolean(), (stack, picks, poison) => {
        const built = opsFor(stack, picks);
        fc.pre(built !== null);
        const ops = [...built!.ops];
        if (poison) ops.push({ op: "removePart", card: "No such card", part: "x" });
        const before = clone(stack);
        const text = saveStackText(stack);
        let result: ReturnType<typeof applyChanges> | undefined;
        try {
          result = applyChanges(stack, { ops });
        } catch (e) {
          expect(e).toBeInstanceOf(AiFormatError);
        }
        expect(poison ? result : true).toBe(poison ? undefined : true);
        expect(stack).toEqual(before);
        expect(saveStackText(stack)).toBe(text);
        // the result is a separate object: changing it never reaches the original
        if (result) {
          expect(result.stack).not.toBe(stack);
          result.stack.name = "changed after the fact";
          result.stack.cards[0]!.name = "changed after the fact";
          expect(stack).toEqual(before);
        }
      }),
      { numRuns: 150 },
    );
  });

  it("a change set with one bad operation fails as a whole, even when earlier operations were fine", () => {
    fc.assert(
      fc.property(
        stackArb,
        fc.constantFrom<unknown>(
          { op: "removePart", card: "No such card", part: "x" },
          { op: "updatePart", card: "Card0", part: "no such part", set: { x: 1 } },
          { op: "updatePart", card: "Card0", part: "p0_0", set: { colour: "red" } },
          { op: "setText", card: "Card0", part: "bg0", text: 5 },
          { op: "frobnicate" },
          "not an object",
          { op: "addCard" },
        ),
        word,
        (stack, bad, script) => {
          const before = clone(stack);
          const good = { op: "updateScript", target: { stack: true }, script };
          expect(() => applyChanges(stack, { ops: [good, bad] })).toThrow(AiFormatError);
          expect(stack).toEqual(before);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("rejects an empty, over-long or malformed change set without touching the stack", () => {
    fc.assert(
      fc.property(stackArb, fc.constantFrom<unknown>({ ops: [] }, { ops: Array.from({ length: 61 }, () => ({ op: "updateScript", target: { stack: true }, script: "" })) }, { ops: "x" }, null, [], 7), (stack, raw) => {
        const before = clone(stack);
        expect(() => applyChanges(stack, raw)).toThrow(AiFormatError);
        expect(stack).toEqual(before);
      }),
      { numRuns: 50 },
    );
  });

  it("refuses to remove the last card", () => {
    const s = newStack("One card");
    s.cards[0]!.name = "Only";
    const before = clone(s);
    expect(() => applyChanges(s, { ops: [{ op: "removeCard", card: "Only" }] })).toThrow(AiFormatError);
    expect(s).toEqual(before);
  });
});

describe("applying a change set and then undoing it (19.5)", () => {
  // The same four assignments AiWindows.tsx makes, run through the real Workspace history.
  function applyLikeTheApp(ws: Workspace, r: ReturnType<typeof applyChanges>): void {
    ws.edit((s) => {
      s.cards = r.stack.cards;
      s.backgrounds = r.stack.backgrounds;
      s.script = r.stack.script;
      s.nextId = r.stack.nextId;
    });
  }

  it("returns a stack equal to the original, and redo returns the changed one", async () => {
    await fc.assert(
      fc.asyncProperty(stackArb, fc.array(pickArb, { minLength: 1, maxLength: 10 }), async (stack, picks) => {
        const built = opsFor(stack, picks);
        fc.pre(built !== null);
        const ws = new Workspace();
        await ws.openStack(stack, null);
        const original = clone(ws.stack!);
        const r = applyChanges(ws.stack!, { ops: built!.ops });
        applyLikeTheApp(ws, r);
        const changed = clone(ws.stack!);
        expect(ws.canUndo).toBe(true);
        ws.undo();
        expect(ws.stack).toEqual(original);
        expect(saveStackText(ws.stack!)).toBe(saveStackText(original));
        ws.redo();
        expect(ws.stack).toEqual(changed);
        ws.saveNow();
      }),
      { numRuns: 60 },
    );
  });

  it("applying one change set is exactly one undo step, including one that adds and removes cards", async () => {
    await fc.assert(
      fc.asyncProperty(stackArb, word, async (stack, name) => {
        fc.pre(stack.cards.length >= 2);
        const ws = new Workspace();
        await ws.openStack(stack, null);
        const original = clone(ws.stack!);
        const r = applyChanges(ws.stack!, {
          ops: [{ op: "addCard", card: { name: `Extra ${name}`, parts: [{ type: "field", name: "T", text: "hi" }] } }, { op: "removeCard", card: stack.cards[0]!.name }, { op: "updateScript", target: { stack: true }, script: name }],
        });
        applyLikeTheApp(ws, r);
        expect(ws.stack!.cards.length).toBe(original.cards.length);
        ws.undo();
        expect(ws.stack).toEqual(original);
        expect(ws.canUndo).toBe(false);
        ws.saveNow();
      }),
      { numRuns: 40 },
    );
  });

  it("the changed stack still loads (the saved form of a change set is valid)", () => {
    fc.assert(
      fc.property(stackArb, fc.array(pickArb, { minLength: 1, maxLength: 10 }), (stack, picks) => {
        const built = opsFor(stack, picks);
        fc.pre(built !== null);
        const { stack: after } = applyChanges(stack, { ops: built!.ops });
        const loaded = loadStackText(saveStackText(after));
        expect(loaded.ok).toBe(true);
      }),
      { numRuns: 60 },
    );
  });
});
