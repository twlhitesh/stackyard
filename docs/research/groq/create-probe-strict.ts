// Research probe: send Stackyard's real "create" prompt to a Groq model, then run the answer through
// the same checks the AI function uses (stackFromAi + validateStack). Prints tokens, time and problems.
// Run: npx tsx docs/research/groq/create-probe.ts [model] [reasoning_effort]
import { readFileSync } from "node:fs";
import { createMessage, systemPrompt } from "../../../src/ai/prompts";
import { checksFromAi, stackFromAi } from "../../../src/ai/format";
import { validateStack } from "../../../src/validator/validate";
import { parseModelJson } from "../../../api/_lib/modes";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const model = process.argv[2] ?? "openai/gpt-oss-120b";
const effort = process.argv[3] ?? "low";
const N = (t: string) => ({ type: [t, "null"] });
const part = { type: "object", additionalProperties: false, required: ["type","name","x","y","w","h","style","script","text","icon","shape","size","visible","locked","shared"], properties: { type: { type: "string", enum: ["button","field","shape"] }, name: { type: "string" }, x: { type: "integer" }, y: { type: "integer" }, w: { type: "integer" }, h: { type: "integer" }, style: N("string"), script: N("string"), text: N("string"), icon: N("string"), shape: N("string"), size: N("integer"), visible: N("boolean"), locked: N("boolean"), shared: N("boolean") } };
const STACK_SCHEMA = { type: "object", additionalProperties: false, required: ["name","script","background","cards","checks"], properties: {
  name: { type: "string" }, script: { type: "string" },
  background: { type: "object", additionalProperties: false, required: ["script","parts"], properties: { script: { type: "string" }, parts: { type: "array", items: part } } },
  cards: { type: "array", items: { type: "object", additionalProperties: false, required: ["name","script","parts"], properties: { name: { type: "string" }, script: { type: "string" }, parts: { type: "array", items: part } } } },
  checks: { type: "array", items: { type: "object", additionalProperties: false, required: ["do","expect"], properties: { do: { type: "array", items: { type: "string" } }, expect: { type: "object", additionalProperties: false, required: ["field","equals","contains"], properties: { field: { type: "string" }, equals: N("string"), contains: N("string") } } } } } } };
const strip = (x: any): any => Array.isArray(x) ? x.map(strip) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null).map(([k, v]) => [k, strip(v)])) : x;
const ideas = [
  
  "A quiz about the planets for my 9 year old, with a score at the end.",
];

for (const idea of ideas) {
  const system = systemPrompt();
  const user = createMessage(idea);
  const t0 = Date.now();
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_schema", json_schema: { name: "stack", strict: true, schema: STACK_SCHEMA } },
      max_completion_tokens: 12000,
      temperature: 0.5,
      ...(model.startsWith("openai/") ? { reasoning_effort: effort, include_reasoning: false } : { reasoning_effort: effort }),
    }),
  });
  const ms = Date.now() - t0;
  const data = (await res.json()) as any;
  console.log(`\n== ${model} (${effort}) "${idea.slice(0, 40)}..." HTTP ${res.status} in ${ms} ms; system ${system.length} chars, user ${user.length} chars`);
  console.log("   remaining TPM:", res.headers.get("x-ratelimit-remaining-tokens"), "reset:", res.headers.get("x-ratelimit-reset-tokens"));
  if (!res.ok) { console.log("   error:", JSON.stringify(data.error)); continue; }
  console.log("   usage:", JSON.stringify({ in: data.usage.prompt_tokens, out: data.usage.completion_tokens, reasoning: data.usage.completion_tokens_details?.reasoning_tokens, cached: data.usage.prompt_tokens_details?.cached_tokens }));
  try {
    const parsed = strip(parseModelJson(data.choices[0].message.content));
    const stack = stackFromAi(parsed);
    const val = await validateStack(stack, { aiLimits: true, checks: checksFromAi(parsed) });
    console.log(`   stack "${stack.name}": ${stack.cards.length} cards, ${stack.cards.reduce((n, c) => n + c.parts.length, 0)} card parts; valid=${val.ok}`);
    if (!val.ok) console.log("   problems:", val.issues.slice(0, 6).map((i) => `${i.where}: ${i.message}`).join(" | "));
  } catch (e) {
    console.log("   format problem:", (e as Error).message);
  }
  await new Promise((r) => setTimeout(r, 61000)); // stay inside the free tier's tokens-per-minute limit
}

