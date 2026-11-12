// How often does the writer pass the checker on the first try, and what does it get wrong?
// Runs the real create prompt on several ideas, N times each, and counts validation messages.
// Cost: about $0.003 a run. Run: npx tsx docs/research/azure/failstats.ts [runsPerIdea]
import { readFileSync } from "node:fs";
import { buildDeps } from "../../../api/_lib/deps";
import { checkAnswer } from "../../../api/_lib/modes";
import { createMessage, systemPrompt } from "../../../src/ai/prompts";
import { parseScript } from "../../../src/interpreter/parser";
import { parseModelJson } from "../../../api/_lib/modes";
import { stackFromAi } from "../../../src/ai/format";

const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const d = buildDeps({ ...env, NODE_ENV: "test" });
const runs = Number(process.argv[2] ?? 2);
const ideas = [
  "A tiny lemonade stand: click the lemons, the sugar and the jug, then sell a cup.",
  "A spelling bee for my class, ten words, with a score at the end",
  "A tiny bakery menu with prices that adds up an order",
  "A treasure map where each island hides a riddle",
  "A haunted lighthouse: click the lamp, the door and the boat to hear the keeper's story",
  "A times-table practice game with a score",
];
const counts = new Map<string, number>();
const names = new Map<string, number>();
const items = new Map<string, number>();
let first = 0, total = 0;
await Promise.all(ideas.flatMap((idea) => Array.from({ length: runs }, async () => {
  const r = await d.provider.generate({ system: systemPrompt(), messages: [{ role: "user", text: createMessage(idea) }], model: d.config.primaryModel, signal: AbortSignal.timeout(90_000) });
  total++;
  if (r.kind !== "text") return void counts.set(`provider ${r.kind}`, (counts.get(`provider ${r.kind}`) ?? 0) + 1);
  const req = { mode: "create" as const, text: idea, adult: true, attempt: Number(process.env.ATTEMPT ?? 1) };
  const c = await checkAnswer(req, null, r.text, 0);
  if (c.ok) return void first++;
  try { const st2 = stackFromAi(parseModelJson(r.text)); const all = [st2.script, ...st2.cards.flatMap((cd) => [cd.script, ...cd.parts.map((x) => x.script)])]; for (const s of all) for (const ln of s.split("\n")) if (/\bitem\b/i.test(ln) && !/itemdelimiter/i.test(ln)) items.set(ln.trim().slice(0, 100), 1); } catch { /* ignore */ }
  try {
    const st = stackFromAi(parseModelJson(r.text));
    const scripts = [st.script, ...st.backgrounds.flatMap((b) => [b.script, ...b.parts.map((x) => x.script)]), ...st.cards.flatMap((cd) => [cd.script, ...cd.parts.map((x) => x.script)])];
    for (const s of scripts) { const pr = parseScript(s); if (!pr.ok) for (const e of pr.errors.slice(0, 1)) console.log("  SYN", e.message.slice(0, 70), "||", (s.split("\n")[e.line - 1] ?? "").trim().slice(0, 110)); }
  } catch { /* format problem */ }
  for (const msg of c.issues.slice(0, 8)) {
    const nm = /(?:function|command|handler) `([^`]+)`|`([^`]+)` is not a property/.exec(msg); if (nm) names.set(nm[1] ?? nm[2]!, (names.get(nm[1] ?? nm[2]!) ?? 0) + 1);
    const key = msg.replace(/"[^"]*"/g, '"_"').replace(/`[^`]*`/g, "`_`").replace(/\d+/g, "N").slice(0, 150);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }})));
console.log(`first-try pass: ${first}/${total}`);
for (const [k, n] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(String(n).padStart(3), k);

console.log('UNKNOWN NAMES:', [...names].sort((a, b) => b[1] - a[1]).map(([k, n]) => k + 'x' + n).join(', '));

console.log('ITEM LINES:\n' + [...items.keys()].slice(0, 14).join('\n'));
