// Smoke test for the Azure deployments: one strict-JSON text call (gpt-oss-120b, deployment "text"),
// one FLUX.2 [pro] picture (deployment "art", about $0.03), one vision look (gpt-4.1-mini, deployment "eye").
// Reads AZURE_AI_KEY from .env.local and never prints it. Run: node docs/research/azure/smoke.mjs [text|art|eye]...
import { readFileSync, writeFileSync } from "node:fs";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const res = "stackyard-ai-kcthi";
const key = env.AZURE_AI_KEY;
const want = process.argv.slice(2).length ? process.argv.slice(2) : ["text"];

async function post(url, body, headers) {
  const t0 = Date.now();
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 400) }; }
  const limits = ["x-ratelimit-remaining-requests", "x-ratelimit-remaining-tokens", "retry-after"].map((h) => `${h.replace("x-ratelimit-", "")}=${r.headers.get(h)}`).join(" ");
  return { status: r.status, ms: Date.now() - t0, json, limits };
}

if (want.includes("text")) {
  const out = await post(`https://${res}.openai.azure.com/openai/v1/chat/completions`, {
    model: "text",
    messages: [{ role: "system", content: "You write HyperTalk stacks as JSON." }, { role: "user", content: 'Make a one-card stack called "Coin" whose button "Flip" puts heads or tails at random into field "Result".' }],
    response_format: { type: "json_schema", json_schema: { name: "stack", strict: true, schema: { type: "object", additionalProperties: false, required: ["name", "script"], properties: { name: { type: "string" }, script: { type: "string" } } } } },
    reasoning_effort: "low",
    max_completion_tokens: 1500,
  }, { "api-key": key });
  console.log(`TEXT: HTTP ${out.status} in ${out.ms} ms; ${out.limits}`);
  console.log("  usage:", JSON.stringify(out.json.usage));
  console.log("  content:", (out.json.choices?.[0]?.message?.content ?? JSON.stringify(out.json.error ?? out.json)).slice(0, 400));
}

if (want.includes("art")) {
  const out = await post(`https://${res}.services.ai.azure.com/providers/blackforestlabs/v1/flux-2-pro?api-version=preview`, {
    model: "art",
    prompt: "Black ink illustration in the style of a 19th-century engraving, white background, strong outlines and crosshatching, no text: a cosy cluttered kitchen at midnight, a big-eyed cat sitting behind a bowl on a wooden table, a kettle on an old stove at the left, a pickle jar and a potted plant at the right, a small window with a crescent moon.",
    width: 1024,
    height: 672,
    output_format: "png",
    num_images: 1,
  }, { Authorization: `Bearer ${key}` });
  console.log(`ART: HTTP ${out.status} in ${out.ms} ms`);
  const j = out.json;
  const b64 = j.data?.[0]?.b64_json ?? j.result?.sample_b64 ?? j.b64_json ?? j.image;
  const url = j.data?.[0]?.url ?? j.result?.sample ?? j.url;
  console.log("  keys:", Object.keys(j).join(","), JSON.stringify(j).slice(0, 300).replace(/[A-Za-z0-9+/=]{200,}/g, "<base64>"));
  if (b64) { writeFileSync("docs/research/azure/flux-kitchen.png", Buffer.from(b64, "base64")); console.log("  saved docs/research/azure/flux-kitchen.png"); }
  else if (url) { const img = await fetch(url); writeFileSync("docs/research/azure/flux-kitchen.png", Buffer.from(await img.arrayBuffer())); console.log("  downloaded to docs/research/azure/flux-kitchen.png"); }
}

if (want.includes("eye")) {
  const png = readFileSync("docs/research/azure/flux-kitchen.png").toString("base64");
  const out = await post(`https://${res}.openai.azure.com/openai/v1/chat/completions`, {
    model: "eye",
    messages: [{ role: "user", content: [
      { type: "text", text: 'List the clickable objects in this picture as JSON {"objects":[{"name":..,"x":..,"y":..,"w":..,"h":..}]} with boxes in pixels of a 512 by 342 card.' },
      { type: "image_url", image_url: { url: `data:image/png;base64,${png}`, detail: "low" } },
    ] }],
    response_format: { type: "json_object" },
    max_tokens: 600,
  }, { "api-key": key });
  console.log(`EYE: HTTP ${out.status} in ${out.ms} ms; usage ${JSON.stringify(out.json.usage)}`);
  console.log("  content:", (out.json.choices?.[0]?.message?.content ?? JSON.stringify(out.json.error ?? out.json)).slice(0, 700));
}


