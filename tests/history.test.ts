import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { Workspace } from "../src/app/store";
import { makeButton, makeField, newStack, type Stack } from "../src/model/types";

// Requirement 17: undo and redo of authoring actions, through the real Workspace.

const open: Workspace[] = [];
async function workspace(stack: Stack = twoCards()): Promise<Workspace> {
  const w = new Workspace();
  await w.openStack(stack, null);
  open.push(w);
  return w;
}
afterEach(() => {
  // dirty() leaves a save timer behind; flush it so no test leaks into the next
  while (open.length) open.pop()!.saveNow();
});

function twoCards(): Stack {
  const s = newStack("History");
  s.cards[0]!.name = "One";
  s.cards.push({ id: s.nextId++, name: "Two", script: "", background: s.backgrounds[0]!.id, parts: [], fieldText: {} });
  return s;
}
const state = (w: Workspace) => JSON.parse(JSON.stringify({ stack: w.stack, cardId: w.cardId }));

type Action = { kind: "rename"; name: string } | { kind: "addButton"; x: number; y: number } | { kind: "script"; text: string } | { kind: "renameCard"; name: string };
const action: fc.Arbitrary<Action> = fc.oneof(
  fc.record({ kind: fc.constant("rename" as const), name: fc.string({ minLength: 1, maxLength: 12 }) }),
  fc.record({ kind: fc.constant("addButton" as const), x: fc.integer({ min: 0, max: 400 }), y: fc.integer({ min: 0, max: 300 }) }),
  fc.record({ kind: fc.constant("script" as const), text: fc.string({ maxLength: 30 }) }),
  fc.record({ kind: fc.constant("renameCard" as const), name: fc.string({ maxLength: 12 }) }),
);
function perform(w: Workspace, a: Action): void {
  if (a.kind === "rename") w.edit((s) => void (s.name = a.name));
  else if (a.kind === "addButton") w.addPart("button", a.x, a.y);
  else if (a.kind === "script") w.saveScript({ type: "stack" }, a.text);
  else w.renameCard(w.stack!.cards[0]!.id, a.name);
}

describe("undo and redo history (Requirement 17)", () => {
  it("starts with nothing to undo or redo", async () => {
    const w = await workspace();
    expect(w.canUndo).toBe(false);
    expect(w.canRedo).toBe(false);
    w.undo();
    w.redo();
    expect(w.stack!.name).toBe("History");
  });

  it("undo restores the exact earlier state and redo restores the later one", async () => {
    await fc.assert(
      fc.asyncProperty(action, async (a) => {
        const w = await workspace();
        const before = state(w);
        perform(w, a);
        const after = state(w);
        expect(w.canUndo).toBe(true);
        w.undo();
        expect(state(w)).toEqual(before);
        expect(w.canUndo).toBe(false);
        expect(w.canRedo).toBe(true);
        w.redo();
        expect(state(w)).toEqual(after);
        expect(w.canRedo).toBe(false);
      }),
      { numRuns: 60 },
    );
  });

  it("undoing every action returns the stack to its state before the first (17.3), and redoing them all returns to the last", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(action, { minLength: 1, maxLength: 30 }), async (actions) => {
        const w = await workspace();
        const start = state(w);
        const states = [start];
        for (const a of actions) {
          perform(w, a);
          states.push(state(w));
        }
        for (let i = actions.length - 1; i >= 0; i--) {
          w.undo();
          expect(state(w)).toEqual(states[i]);
        }
        expect(state(w)).toEqual(start);
        expect(w.canUndo).toBe(false);
        for (let i = 1; i <= actions.length; i++) {
          w.redo();
          expect(state(w)).toEqual(states[i]);
        }
        expect(w.canRedo).toBe(false);
      }),
      { numRuns: 40 },
    );
  });

  it("matches a simple model for any mix of changes, undos and redos", async () => {
    const step = fc.oneof(action, fc.constant("undo" as const), fc.constant("redo" as const));
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 40 }), async (steps) => {
        const w = await workspace();
        let past: unknown[] = [];
        let future: unknown[] = [];
        let now = state(w);
        for (const s of steps) {
          if (s === "undo") {
            if (past.length) {
              future.push(now);
              now = past.pop();
            }
            w.undo();
          } else if (s === "redo") {
            if (future.length) {
              past.push(now);
              now = future.pop();
            }
            w.redo();
          } else {
            past.push(now);
            future = [];
            perform(w, s);
            now = state(w);
          }
          expect(state(w)).toEqual(now);
          expect(w.canUndo).toBe(past.length > 0);
          expect(w.canRedo).toBe(future.length > 0);
        }
      }),
      { numRuns: 40 },
    );
  });

  it("a new change after an undo clears redo", async () => {
    const w = await workspace();
    w.edit((s) => void (s.name = "A"));
    w.edit((s) => void (s.name = "B"));
    w.undo();
    expect(w.canRedo).toBe(true);
    w.edit((s) => void (s.name = "C"));
    expect(w.canRedo).toBe(false);
    w.redo();
    expect(w.stack!.name).toBe("C");
  });

  it("keeps the last 50 actions and no more (17.1)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 120 }), async (n) => {
        const w = await workspace();
        for (let i = 1; i <= n; i++) w.edit((s) => void (s.name = `v${i}`));
        let undone = 0;
        while (w.canUndo) {
          w.undo();
          undone++;
        }
        expect(undone).toBe(Math.min(n, 50));
        // the oldest state still reachable is the one n-50 actions in (or the very start)
        expect(w.stack!.name).toBe(n <= 50 ? "History" : `v${n - 50}`);
        let redone = 0;
        while (w.canRedo) {
          w.redo();
          redone++;
        }
        expect(redone).toBe(undone);
        expect(w.stack!.name).toBe(`v${n}`);
      }),
      { numRuns: 15 },
    );
  });

  it("a full 50 actions can all be undone (the minimum the requirement asks for)", async () => {
    const w = await workspace();
    for (let i = 1; i <= 50; i++) w.edit((s) => void (s.name = `v${i}`));
    for (let i = 0; i < 50; i++) w.undo();
    expect(w.stack!.name).toBe("History");
    expect(w.canUndo).toBe(false);
  });

  it("opening another stack starts a fresh history", async () => {
    const w = await workspace();
    w.edit((s) => void (s.name = "A"));
    w.undo();
    await w.openStack(twoCards(), null);
    expect(w.canUndo).toBe(false);
    expect(w.canRedo).toBe(false);
  });

  it("undoing a card delete brings the card back", async () => {
    const w = await workspace();
    const second = w.stack!.cards[1]!.id;
    w.runner!.currentCardId = second;
    w.cardId = second;
    w.deleteCard(second);
    expect(w.stack!.cards.map((c) => c.id)).not.toContain(second);
    w.undo();
    expect(w.stack!.cards.map((c) => c.id)).toContain(second);
  });

  it("changes made by running scripts are not in the history (17.4)", async () => {
    const s = twoCards();
    const f = makeField(s.nextId++, "Out", { x: 10, y: 10, w: 100, h: 30 });
    const b = makeButton(s.nextId++, "Go", { x: 10, y: 60, w: 80, h: 26 }, 'on mouseUp\n  -- fill the field\n  put "hello" into field "Out"\n  set the name of card 1 to "Renamed"\nend mouseUp');
    s.cards[0]!.parts.push(f, b);
    const w = await workspace(s);
    await w.send("mouseUp", { type: "part", id: b.id, layer: "card", owner: s.cards[0]!.id });
    expect(w.stack!.cards[0]!.name).toBe("Renamed");
    expect((w.stack!.cards[0]!.parts[0] as { text: string }).text).toBe("hello");
    expect(w.canUndo).toBe(false);
    // a real authoring action afterwards undoes only itself, so the script's changes stay
    w.renameCard(w.stack!.cards[1]!.id, "Second");
    w.undo();
    expect(w.stack!.cards[0]!.name).toBe("Renamed");
    expect(w.stack!.cards[1]!.name).toBe("Two");
  });

  it("typing into a field is not an authoring action and adds no undo step", async () => {
    const s = twoCards();
    const f = makeField(s.nextId++, "Note", { x: 10, y: 10, w: 100, h: 30 });
    f.lockText = false;
    s.cards[0]!.parts.push(f);
    const w = await workspace(s);
    w.typeInField(f.id, "typed by a person");
    expect(w.canUndo).toBe(false);
  });
});
