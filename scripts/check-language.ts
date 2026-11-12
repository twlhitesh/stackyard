// Checks the HyperTalk interpreter against its own documentation and against phrases the language is known for.
//   1. Every built-in function has an entry in the Language_Reference.
//   2. Every example in the Language_Reference parses.
//   3. Classic HyperTalk phrases (the BNF in "HyperTalk 2.2: The Book") parse.
// Run: npm run check:language   (exit 1 on any failure)
import { parseScript, parseStatements } from "../src/interpreter/parser";
import { REFERENCE, missingFunctionEntries } from "../src/interpreter/reference";

let bad = 0;
const fail = (what: string, why: string) => {
  bad++;
  console.error(`FAIL ${what}: ${why}`);
};

for (const name of missingFunctionEntries()) fail(`reference entry for "${name}"`, "the interpreter has it, the Language_Reference does not");

for (const r of REFERENCE) {
  const ok = parseStatements(r.example).ok || parseScript(r.example).ok;
  if (!ok) fail(`example of "${r.name}"`, "does not parse");
}

const CLASSICS = [
  'put the first word of the third line of field "hello" into field "goodbye"',
  "put the last char of the second word of line 2 of x into y",
  "put the number of lines in x into n",
  "put the number of words of x into n",
  "put word 2 to 4 of x into y",
  'put item 3 of "a,b,c" into x',
  "go to the next card",
  "go to the last card",
  'put "hi" after the second line of field "Notes"',
  "add 1 to n\nsubtract 2 from n\nmultiply n by 3\ndivide n by 4",
  'ask "What number do you want to square?"\nput it * it into field "Answer"',
  'answer "This is displayed." with "Aha."',
  "put random(6) + 1 into roll",
  "if x is not in y then put 1 into z",
  "repeat with i = 1 to 3\n  add i to n\nend repeat",
  "repeat 3 times\n  beep\nend repeat",
  "repeat 3\n  beep\nend repeat",
  "repeat for 3 times\n  beep\nend repeat",
  'delete line 2 of field "List"',
  "delete the last word of x",
  'sort lines of field "List" descending numeric',
  "sort items of x",
  'if there is a card "Help" then go to card "Help"',
  'if there is no button "Go" then beep',
  "push card\npop card",
  "put the mouseLoc into where",
  'if the clickLoc is within the rect of button "Door" then beep',
  'if the mouseH is not within "0,0,10,10" then beep',
  "wait until the mouse is up",
  "repeat until n > 10\n  add 1 to n\nend repeat",
  "put the length of x into n",
  "put x contains y into z",
  "put the second button into b",
  'set the loc of button "Ball" to 100, 80',
  'set the rect of button "Ball" to 10, 10, 90, 40',
];
for (const src of CLASSICS) {
  const r = parseStatements(src);
  if (!r.ok) fail(JSON.stringify(src), r.errors[0]?.message ?? "does not parse");
}

if (bad) {
  console.error(`\n${bad} problem${bad === 1 ? "" : "s"}.`);
  process.exit(1);
}
console.log(`ok: ${REFERENCE.length} reference entries, ${CLASSICS.length} classic phrases`);
