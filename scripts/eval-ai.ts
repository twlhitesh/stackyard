// Measures how well the real AI builds stacks: runs a fixed set of requests through the same function the app calls
// (api/_lib/handler.ts), retrying as the app does, and reports how often the first answer passed Stackyard's checker,
// how many attempts it took, and how much of each stack the checker pressed.
//
// Run: npm run eval:ai [-- --only 3 --limit 6]     Needs AZURE_* or GROQ_API_KEY in .env.local. Text only: no pictures are drawn.
// Costs a few cents. Results go to docs/eval/ai-eval-<date>.md. With LANGFUSE_* set, every request is also traced
// (environment "eval"), so a bad run can be opened in Langfuse and read step by step.
import { mkdirSync, writeFileSync } from "node:fs";
import { buildDeps } from "../api/_lib/deps";
import { handleGenerate } from "../api/_lib/handler";
import type { GenerateRequest, GenerateResponse } from "../src/ai/protocol";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* keys may already be in the environment */
}
process.env.AI_ART_ENABLED = "false";
process.env.LANGFUSE_ENVIRONMENT ??= "eval";
// Traces keep the prompt and answer only for requests that carry an access code. To read them in Langfuse, run the eval
// with EVAL_ACCESS_CODE set to a code whose hash is in the environment (see docs/observability.md). Without it, they hold timings and counts only.
const accessCode = process.env.EVAL_ACCESS_CODE || undefined;

/** Each request is something a teacher, parent, hobbyist or shop owner might type. */
const PROMPTS = [
  "A times-table quiz for a 3rd grader that keeps score and says well done at the end.",
  "A recipe box with three recipes. Each card shows the ingredients and a button to go to the next recipe.",
  "A flashcard deck for ten Spanish animal words. Click the card to flip it, then a button for the next word.",
  "A haunted house where you click doors to move between rooms and find a key to open the last door.",
  "A bake sale price list for a school. Type how many of each item and a button adds up the total.",
  "A pet care checklist for a family with a dog and a cat. Clicking an item ticks it off.",
  "A small inventory for a comic shop: name, price and how many are in stock, with a button that sells one.",
  "A choose-your-own-adventure about a lost robot with three endings.",
  "A planet quiz with five multiple choice questions about the solar system and a final score.",
  "A reading log where a child types a book title and pages and sees a running total of pages read.",
  "A quiz about world capitals where wrong answers get a hint instead of the answer.",
  "A guess-the-number game: the stack picks a number from 1 to 20 and says higher or lower.",
];

interface Row {
  prompt: string;
  passed: boolean;
  attempts: number;
  seconds: number;
  cards: number;
  buttons: string;
  complete: boolean;
  problems: string[];
  failure: string;
}

const argv = process.argv.slice(2);
const flag = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? Number(argv[i + 1]) : undefined;
};
const limit = flag("limit") ?? PROMPTS.length;
const onlyList = argv.includes("--only") ? argv[argv.indexOf("--only") + 1]!.split(",").map(Number) : undefined;
const picks = onlyList ? onlyList.map((n) => PROMPTS[n - 1]!).filter(Boolean) : PROMPTS.slice(0, limit);

const deps = buildDeps(process.env);
if (!deps.config.enabled) {
  console.error("The AI is not set up: put AZURE_AI_ENDPOINT and AZURE_AI_KEY (or GROQ_API_KEY) in .env.local.");
  process.exit(1);
}

async function ask(body: GenerateRequest): Promise<GenerateResponse> {
  const req = new Request("http://localhost/api/generate", {
    method: "POST",
    headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify(body),
  });
  return (await (await handleGenerate(req, deps)).json()) as GenerateResponse;
}

async function one(prompt: string): Promise<Row> {
  const t0 = Date.now();
  const row: Row = { prompt, passed: false, attempts: 0, seconds: 0, cards: 0, buttons: "-", complete: false, problems: [], failure: "" };
  let body: GenerateRequest = { mode: "create", text: prompt, adult: true, attempt: 1, judgeCode: accessCode };
  for (;;) {
    row.attempts = body.attempt;
    const res = await ask(body);
    if (res.ok && res.kind === "stack") {
      row.passed = true;
      row.cards = res.stack.cards.length;
      if (res.coverage) {
        row.buttons = `${res.coverage.buttonsRun}/${res.coverage.buttonsTotal}`;
        row.complete = res.coverage.complete;
      }
      break;
    }
    if (!res.ok && res.retry) {
      row.problems = res.issues.slice(0, 4);
      body = { mode: "create", text: prompt, adult: true, judgeCode: accessCode, attempt: res.attempt, genId: res.genId, token: res.token, feedback: { issues: res.issues, previous: res.previous } };
      continue;
    }
    row.failure = res.ok ? "unexpected answer" : `${res.code}: ${res.message}`;
    break;
  }
  row.seconds = Math.round((Date.now() - t0) / 100) / 10;
  return row;
}

console.log(`model ${deps.config.primaryModel}${deps.config.fallbackModel ? ` (backup ${deps.config.fallbackModel})` : ""}, ${picks.length} request${picks.length === 1 ? "" : "s"}\n`);
const rows: Row[] = [];
for (const [i, p] of picks.entries()) {
  const r = await one(p);
  rows.push(r);
  console.log(`${String(i + 1).padStart(2)}. ${r.passed ? "PASS" : "FAIL"} attempts=${r.attempts} ${r.seconds}s cards=${r.cards} buttons=${r.buttons}  ${p.slice(0, 60)}${r.passed ? "" : r.problems.map((x) => `\n      ${x.slice(0, 200)}`).join("")}`);
}

const n = rows.length;
const passed = rows.filter((r) => r.passed);
const first = rows.filter((r) => r.passed && r.attempts === 1).length;
const complete = passed.filter((r) => r.complete).length;
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);
const summary = [
  `- Requests: ${n}`,
  `- Passed the checker (within 3 attempts): ${passed.length} of ${n}`,
  `- Passed on the first attempt: ${first} of ${n}`,
  `- Mean attempts when passed: ${mean(passed.map((r) => r.attempts))}`,
  `- Passed with every button pressed: ${complete} of ${passed.length}`,
  `- Mean time: ${mean(rows.map((r) => r.seconds))} s`,
].join("\n");
console.log(`\n${summary}`);

mkdirSync("docs/eval", { recursive: true });
const date = new Date().toISOString().slice(0, 10);
// only a run of every request is the record; partial runs (--only, --limit) get their own file
const file = `docs/eval/ai-eval-${date}${picks.length === PROMPTS.length ? "" : "-partial"}.md`;
const table = rows.map((r, i) => `| ${i + 1} | ${r.passed ? "pass" : "FAIL"} | ${r.attempts} | ${r.seconds} | ${r.cards} | ${r.buttons} | ${r.prompt.replace(/\|/g, "/")}${r.failure ? ` (${r.failure})` : ""} |`).join("\n");
const firstProblems = rows.flatMap((r, i) => (r.passed ? [] : [`- **#${i + 1}**`, ...r.problems.map((p) => `  - ${p.replace(/\s+/g, " ").slice(0, 220)}`)])).join("\n");
writeFileSync(
  file,
  `# AI evaluation, ${date}\n\nModel: \`${deps.config.primaryModel}\`${deps.config.fallbackModel ? `, backup \`${deps.config.fallbackModel}\`` : ""}. Run with \`npm run eval:ai\`. Text only; no pictures.\n\n${summary}\n\n| # | Result | Attempts | Seconds | Cards | Buttons pressed | Request |\n|---|---|---|---|---|---|---|\n${table}\n\n## Why the failures failed (the checker's last answer)\n\n${firstProblems || "Nothing failed."}\n`,
);
console.log(`\nwritten to ${file}`);
process.exit(passed.length === n ? 0 : 1);
