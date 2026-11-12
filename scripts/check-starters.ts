// Checks every starter script the way Stackyard checks AI output: it must parse, and pressing its part on a copy of
// a stack must not hit an error. Run: npx tsx scripts/check-starters.ts
import { STARTERS, insertStarter, type StarterFor } from "../src/app/starters";
import { makeButton, makeField, newStack, type Stack } from "../src/model/types";
import { parseScript } from "../src/interpreter/parser";
import { validateStack } from "../src/validator/validate";

function stackFor(kind: StarterFor, script: string, needs?: string): Stack {
  const st = newStack("Starter check");
  const card = st.cards[0]!;
  const bg = st.backgrounds[0]!;
  // a second card so "go to next card" has somewhere to go
  st.cards.push({ ...structuredClone(card), id: 9001, name: "Two", parts: [] });
  let id = 100;
  if (needs) card.parts.push({ ...makeField(id++, needs, { x: 20, y: 20, w: 120, h: 30 }, needs === "Score" ? "0" : "Paris"), lockText: false });
  if (kind === "button") card.parts.push(makeButton(id++, "Try me", { x: 200, y: 200, w: 100, h: 30 }, script));
  if (kind === "field") card.parts.push({ ...makeField(id++, "Typed", { x: 200, y: 120, w: 140, h: 30 }, "Paris"), script });
  if (kind === "card") card.script = script;
  if (kind === "background") bg.script = script;
  if (kind === "stack") st.script = script;
  st.nextId = id + 10;
  return st;
}

let bad = 0;
for (const [kind, list] of Object.entries(STARTERS) as [StarterFor, (typeof STARTERS)[StarterFor]][]) {
  for (const st of list) {
    const p = parseScript(st.script);
    if (!p.ok) {
      bad++;
      console.log(`FAIL ${kind} "${st.label}": ${p.errors[0]!.message}`);
      continue;
    }
    if (!/^\s*--/.test(st.script)) {
      bad++;
      console.log(`FAIL ${kind} "${st.label}": the first line must be a comment`);
    }
    const v = await validateStack(stackFor(kind, st.script, st.needs?.name), { thorough: true });
    console.log(`${v.ok ? "ok  " : "FAIL"} ${kind} "${st.label}"`);
    if (!v.ok) (bad++, v.issues.slice(0, 4).forEach((i) => console.log(`     ${i.where}: ${i.message}`)));
  }
}

// insertStarter keeps what was there
const a = insertStarter("", STARTERS.button[0]!);
const b = insertStarter(a, STARTERS.button[1]!); // same message: replaced
const c = insertStarter("on mouseEnter\n  beep\nend mouseEnter", STARTERS.button[0]!); // different: added
const ok = a === STARTERS.button[0]!.script && b === STARTERS.button[1]!.script && c.includes("mouseEnter") && c.includes("answer");
console.log(`${ok ? "ok  " : "FAIL"} insertStarter replaces the same handler and keeps others`);
if (!ok) (bad++, console.log(b, "\n---\n", c));
process.exit(bad ? 1 : 0);
