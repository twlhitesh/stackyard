// End-to-end success rate of a build through the real /api/generate handler (text only: pictures are not drawn,
// so this costs about $0.004 a build). Counts how many attempts each build needed, like the app's retry loop does.
// Run: npx tsx docs/research/azure/success.ts [buildsPerIdea]
import { readFileSync } from "node:fs";
import { buildDeps } from "../../../api/_lib/deps";
import { handleGenerate } from "../../../api/_lib/handler";
import type { GenerateResponse } from "../../../src/ai/protocol";

const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const deps = buildDeps({ ...env, NODE_ENV: "test", AI_VISITOR_DAILY_LIMIT: "1000" });
const inner = deps.provider;
deps.provider = { async generate(r) { const t0 = Date.now(); const out = await inner.generate(r); if (out.kind !== "text") console.log(`  provider ${r.model}: ${out.kind} after ${Date.now() - t0} ms`); return out; } };
const n = Number(process.argv[2] ?? 2);
const ideas = (process.env.ONLY ? [process.env.ONLY] : [
  "A tiny lemonade stand: click the lemons, the sugar and the jug, then sell a cup.",
  "A spelling bee for my class, ten words, with a score at the end",
  "A tiny bakery menu with prices that adds up an order",
  "A treasure map where each island hides a riddle",
  "A haunted lighthouse: click the lamp, the door and the boat to hear the keeper's story",
  "A times-table practice game with a score",
  "A flashcard quiz about the planets with a score",
  "A choose-your-own-adventure about a lost robot in a junkyard",
]);
const origin = "http://localhost:5173";
const req = (body: unknown, ip: string) => new Request(origin + "/api/generate", { method: "POST", headers: { origin, host: "localhost:5173", "x-forwarded-for": ip, "content-type": "application/json" }, body: JSON.stringify(body) });

const tally = { ok1: 0, ok2: 0, ok3: 0, failed: 0 };
const times: number[] = [];
const why = new Map<string, number>();
// three builds at a time, like a few judges using the site together
const jobs = ideas.flatMap((idea, i) => Array.from({ length: n }, (_, k) => ({ idea, i, k })));
let cursor = 0;
await Promise.all(Array.from({ length: 3 }, async () => { for (;;) { const job = jobs[cursor++]; if (!job) return; await (async ({ idea, i, k }) => {
  const ip = `10.0.${i}.${k + 1}`;
  const t0 = Date.now();
  let body: Record<string, unknown> = { mode: "create", text: idea, adult: true, attempt: 1 };
  for (;;) {
    const res = (await (await handleGenerate(req(body, ip), deps)).json()) as GenerateResponse;
    if (res.ok) {
      tally[`ok${res.attempts}` as "ok1"]++;
      times.push(Date.now() - t0);
      return;
    }
    if (!("retry" in res) || !res.retry) {
      tally.failed++;
      why.set(("message" in res ? res.message : "?").slice(0, 80), (why.get(("message" in res ? res.message : "?").slice(0, 80)) ?? 0) + 1);
      return;
    }
    for (const issue of res.issues.slice(0, 2)) why.set("retry: " + issue.replace(/"[^"]*"/g, '"_"').replace(/\d+/g, "N").slice(0, 100), (why.get("retry: " + issue.replace(/"[^"]*"/g, '"_"').replace(/\d+/g, "N").slice(0, 100)) ?? 0) + 1);
    body = { ...body, attempt: res.attempt, genId: res.genId, token: res.token, feedback: { issues: res.issues, previous: res.previous } };
  }
})(job); } }));
const total = tally.ok1 + tally.ok2 + tally.ok3 + tally.failed;
times.sort((a, b) => a - b);
console.log(`builds: ${total}  first try: ${tally.ok1}  second: ${tally.ok2}  third: ${tally.ok3}  FAILED: ${tally.failed}`);
console.log(`median ${Math.round((times[Math.floor(times.length / 2)] ?? 0) / 1000)} s, slowest ${Math.round((times[times.length - 1] ?? 0) / 1000)} s`);
for (const [k, c] of [...why].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(String(c).padStart(3), k);
