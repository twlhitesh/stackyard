// Property checks: statements that must hold for many random stacks and change sets, not just a few hand-picked ones.
// A fixed seed makes every run the same, so a failure can be replayed. Run: npx tsx scripts/check-properties.ts
import { applyChanges, MAX_OPS } from "../src/ai/changes";
import { loadStackText, saveStackText } from "../src/model/schema";
import { allocId, makeButton, makeField, newStack, type Stack } from "../src/model/types";

/** A small seeded random generator (mulberry32). */
function rng(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { int: (n: number) => Math.floor(next() * n), pick: <T>(xs: T[]): T => xs[Math.floor(next() * xs.length)]! };
}
type Rng = ReturnType<typeof rng>;

const SCRIPT = (note: string) => `on mouseUp\n  -- ${note}\n  beep\nend mouseUp`;

function randomStack(r: Rng): Stack {
  const s = newStack(`Stack ${r.int(1000)}`);
  const cards = 1 + r.int(4);
  for (let c = 0; c < cards; c++) {
    const card = c === 0 ? s.cards[0]! : { ...structuredClone(s.cards[0]!), id: allocId(s), parts: [], fieldText: {} };
    card.name = `Card ${c + 1}`;
    for (let p = 0; p < 1 + r.int(4); p++) {
      const rect = { x: r.int(400), y: r.int(250), w: 40 + r.int(80), h: 20 + r.int(40) };
      card.parts.push(r.int(2) ? makeButton(allocId(s), `B${c}${p}`, rect, SCRIPT(`press ${c}${p}`)) : makeField(allocId(s), `F${c}${p}`, rect, `text ${r.int(100)}`));
    }
    if (c > 0) s.cards.push(card);
  }
  return s;
}

/** Operations that make sense for this stack, mixed with a few that don't. */
function randomOps(r: Rng, s: Stack): unknown[] {
  const ops: unknown[] = [];
  for (let i = 0; i < 1 + r.int(6); i++) {
    const card = r.pick(s.cards);
    const part = card.parts.length ? r.pick(card.parts) : undefined;
    const kind = r.int(7);
    if (kind === 0) ops.push({ op: "addCard", card: { name: `New ${i}`, parts: [] } });
    else if (kind === 1 && part) ops.push({ op: "updatePart", card: card.name, part: part.name, set: { x: r.int(300), y: r.int(200) } });
    else if (kind === 2 && part) ops.push({ op: "updateScript", target: { card: card.name, part: part.name }, script: SCRIPT(`changed ${i}`) });
    else if (kind === 3 && part?.kind === "field") ops.push({ op: "setText", card: card.name, part: part.name, text: `new text ${i}` });
    else if (kind === 4 && part) ops.push({ op: "removePart", card: card.name, part: part.name });
    else if (kind === 5) ops.push({ op: "removeCard", card: r.int(2) ? card.name : "No such card" });
    else ops.push({ op: r.pick(["nonsense", "updatePart"]), card: "Nowhere" });
  }
  return ops;
}

let bad = 0;
const failures: string[] = [];
function property(name: string, runs: number, body: (r: Rng, run: number) => string | undefined) {
  let failed: string | undefined;
  for (let run = 0; run < runs && !failed; run++) {
    const message = body(rng(1000 + run), run);
    if (message) failed = `seed ${1000 + run}: ${message}`;
  }
  console.log(`${failed ? "FAIL" : "ok  "} ${name} (${runs} random cases)`);
  if (failed) (bad++, failures.push(`${name}: ${failed}`));
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const attempt = (s: Stack, ops: unknown[]) => {
  try {
    return { ok: true as const, result: applyChanges(s, { ops }) };
  } catch {
    return { ok: false as const };
  }
};

property("saving a stack and loading it gives the same stack", 200, (r) => {
  const s = randomStack(r);
  const back = loadStackText(saveStackText(s));
  return back.ok && same(back.stack, s) ? undefined : "the loaded stack differs";
});

property("applying a change set never changes the stack it was given, whether it works or not", 300, (r) => {
  const s = randomStack(r);
  const before = JSON.stringify(s);
  attempt(s, randomOps(r, s));
  return JSON.stringify(s) === before ? undefined : "the original was changed";
});

property("a change set with one bad operation fails as a whole", 200, (r) => {
  const s = randomStack(r);
  const ops = [...randomOps(r, s).filter((o) => (o as { op: string }).op === "addCard"), { op: "setText", card: "No such card", part: "x", text: "y" }];
  return attempt(s, ops).ok ? "it was accepted" : undefined;
});

property("changing one part leaves every other part and card exactly as it was", 200, (r) => {
  const s = randomStack(r);
  const card = r.pick(s.cards);
  const target = r.pick(card.parts);
  const out = attempt(s, [{ op: "updatePart", card: card.name, part: target.name, set: { x: 7 } }]);
  if (!out.ok) return "a valid change was refused";
  const after = out.result.stack;
  for (const c of s.cards) {
    const now = after.cards.find((x) => x.id === c.id);
    if (!now) return "a card disappeared";
    for (const p of c.parts) if (p.id !== target.id && !same(now.parts.find((q) => q.id === p.id), p)) return `part ${p.name} changed`;
  }
  return out.result.entries.length === 1 ? undefined : "more than one change was listed";
});

property("a stack that has had a change applied still saves and loads", 200, (r) => {
  const s = randomStack(r);
  const out = attempt(s, randomOps(r, s));
  if (!out.ok) return undefined;
  const back = loadStackText(saveStackText(out.result.stack));
  return back.ok ? undefined : "the changed stack no longer loads";
});

property("empty and oversized change sets are refused", 1, (r) => {
  const s = randomStack(r);
  const tooMany = Array.from({ length: MAX_OPS + 1 }, () => ({ op: "addCard", card: { name: "X" } }));
  return !attempt(s, []).ok && !attempt(s, tooMany).ok ? undefined : "one was accepted";
});

if (bad) {
  console.log("");
  failures.forEach((f) => console.log(`  ${f}`));
  process.exit(1);
}
console.log("\nok: every property held");
