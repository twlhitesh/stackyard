// Runs Stackyard's own checker (parse, dry run, press every button on a copy) on every sample stack.
// Run: npx tsx scripts/check-samples.ts
import { SAMPLES } from "../src/samples";
import { validateStack } from "../src/validator/validate";

let bad = 0;
for (const s of SAMPLES) {
  const stack = s.build();
  const v = await validateStack(stack, { thorough: true });
  const pics = stack.cards.filter((c) => c.picture).length;
  console.log(`${v.ok ? "ok  " : "FAIL"} ${s.name}: ${stack.cards.length} cards, ${pics} pictures${v.coverage ? `, coverage ${JSON.stringify(v.coverage).slice(0, 120)}` : ""}`);
  if (!v.ok) { bad++; for (const i of v.issues.slice(0, 8)) console.log(`     ${i.where}: ${i.message}`); }
}
process.exit(bad ? 1 : 0);
