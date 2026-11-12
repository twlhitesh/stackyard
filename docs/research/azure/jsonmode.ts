// Compare ways to get clean JSON from Azure: gpt-oss-120b with and without JSON mode, and other deployments.
// Each variant runs the real create prompt N times and reports how many answers parse into a stack.
// Run: npx tsx docs/research/azure/jsonmode.ts <variant> [n]   variants: oss-json, oss-plain, <deployment>-json
import { readFileSync } from "node:fs";
import { OpenAiCompatProvider } from "../../../api/_lib/provider";
import { parseModelJson } from "../../../api/_lib/modes";
import { stackFromAi, checksFromAi } from "../../../src/ai/format";
import { createMessage, systemPrompt } from "../../../src/ai/prompts";
import { validateStack } from "../../../src/validator/validate";

const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const url = env.AZURE_AI_ENDPOINT.replace(".services.ai.azure.com", ".openai.azure.com") + "/openai/v1/chat/completions";
const variant = process.argv[2] ?? "oss-plain";
const n = Number(process.argv[3] ?? 3);
const [dep, mode] = variant.startsWith("oss") ? ["text", variant.slice(4)] : [variant.slice(0, variant.lastIndexOf("-")), variant.slice(variant.lastIndexOf("-") + 1)];
const extra: Record<string, unknown> = mode === "plain" ? { response_format: undefined } : {};
if (!dep.startsWith("text")) extra.reasoning_effort = dep === "writer" ? (process.env.EFFORT ?? "low") : undefined;
const p = new OpenAiCompatProvider({ url, key: env.AZURE_AI_KEY, auth: "api-key", extra });
const ideas = [
  "A midnight kitchen adventure: a hungry cat, a kettle, a pickle jar. Click things to find three snack ingredients.",
  "A quiz about the planets for my 9 year old, with a score at the end.",
  "A haunted lighthouse: click the lamp, the door and the boat to hear the keeper's story.",
];
let good = 0;
for (let i = 0; i < n; i++) {
  const t0 = Date.now();
  const r = await p.generate({ system: systemPrompt(), messages: [{ role: "user", text: createMessage(ideas[i % ideas.length]!) }], model: dep, signal: new AbortController().signal });
  let verdict = r.kind;
  if (r.kind === "text") {
    try {
      const raw = parseModelJson(r.text);
      const s = stackFromAi(raw);
      const v = await validateStack(s, { aiLimits: true, checks: checksFromAi(raw) });
      const pics = ((raw as any).cards ?? []).filter((c: any) => typeof c.picture === "string").length;
      const spots = ((raw as any).cards ?? []).flatMap((c: any) => c.parts ?? []).filter((x: any) => typeof x.spot === "string").length;
      verdict = `${v.ok ? "VALID" : "invalid: " + v.issues.slice(0, 2).map((x) => x.message).join(" | ")} (${s.cards.length} cards, ${pics} pictures, ${spots} spots)`;
      if (v.ok) good++;
    } catch (e) {
      verdict = `BROKEN JSON: ${(e as Error).message} :: ${r.text.slice(0, 80)}`;
    }
  }
  console.log(`${variant} #${i + 1}: ${Date.now() - t0} ms ${verdict}`);
}
console.log(`${variant}: ${good}/${n} valid`);

