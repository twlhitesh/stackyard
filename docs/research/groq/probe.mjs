// Research probe for the Groq API: lists models, then sends one small strict-JSON request per model and
// prints latency, token usage and the rate-limit headers. Reads GROQ_API_KEY from .env.local; never prints it.
// Run: node docs/research/groq/probe.mjs
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const key = env.GROQ_API_KEY;
if (!key) throw new Error("GROQ_API_KEY is not in .env.local");
const base = "https://api.groq.com/openai/v1";
const H = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

const models = await (await fetch(`${base}/models`, { headers: H })).json();
console.log("MODELS:", models.data.map((m) => `${m.id} (ctx ${m.context_window}, max out ${m.max_completion_tokens ?? "?"})`).join("\n  "));

const schema = {
  type: "object",
  properties: {
    name: { type: "string" },
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, script: { type: "string" } },
        required: ["name", "script"],
        additionalProperties: false,
      },
    },
  },
  required: ["name", "cards"],
  additionalProperties: false,
};

const prompt = 'Make a two-card HyperTalk stack called "Coin". Card 1 script: on mouseUp, put "heads" or "tails" at random into field "Result". Card 2 script: on openCard, beep.';

for (const model of (process.argv[2] ?? "openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b").split(",")) {
  const body = {
    model,
    messages: [{ role: "system", content: "You write HyperTalk stacks as JSON." }, { role: "user", content: prompt }],
    response_format: { type: "json_schema", json_schema: { name: "stack", strict: true, schema } },
    max_completion_tokens: 2000,
    temperature: 0.4,
    ...(model.startsWith("openai/") ? { reasoning_effort: "low", include_reasoning: false } : { reasoning_effort: "none" }),
  };
  const t0 = Date.now();
  const res = await fetch(`${base}/chat/completions`, { method: "POST", headers: H, body: JSON.stringify(body) });
  const ms = Date.now() - t0;
  const hdr = ["x-ratelimit-limit-requests", "x-ratelimit-remaining-requests", "x-ratelimit-limit-tokens", "x-ratelimit-remaining-tokens", "x-ratelimit-reset-tokens", "retry-after"]
    .map((h) => `${h.replace("x-ratelimit-", "")}=${res.headers.get(h)}`).join(" ");
  const data = await res.json();
  console.log(`\n== ${model}: HTTP ${res.status} in ${ms} ms\n  ${hdr}`);
  if (!res.ok) { console.log("  error:", JSON.stringify(data.error)); continue; }
  console.log("  usage:", JSON.stringify(data.usage));
  console.log("  content:", data.choices[0].message.content.slice(0, 400));
}
