// Research probe: can a Groq text model draw a card picture as SVG? Saves each answer to docs/research/groq/svg-*.svg.
// Run: node docs/research/groq/svg-probe.mjs [model]
import { readFileSync, writeFileSync } from "node:fs";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const model = process.argv[2] ?? "openai/gpt-oss-120b";
const scenes = [
  ["kitchen", "A cosy cluttered kitchen at night: a big-eyed cat sitting behind a bowl on a wooden table, a kettle on a stove at the left, a jar of pickles and a potted plant at the right, a small window with a crescent moon."],
  ["lighthouse", "A lighthouse on rocks at the right, waves in the foreground, a rowing boat at the left, seagulls, a big moon behind clouds."],
];
const system = `You draw pictures for a 512 by 342 pixel black-and-white card, in the style of 1980s desktop paint programs.
Answer with one SVG only: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 342">.
Use only rect, circle, ellipse, line, polyline, polygon and path. Fill with shades of gray (#000 to #fff) and black strokes; the picture will be dithered to 1-bit, so mid grays become patterns.
Draw a full scene edge to edge with a clear foreground, middle ground and background, and plenty of detail. No text, no gradients, no filters, no images.`;

for (const [slug, scene] of scenes) {
  const t0 = Date.now();
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content: scene }], max_completion_tokens: 6000, temperature: 0.7, ...(model.startsWith("openai/") ? { reasoning_effort: "medium", include_reasoning: false } : { reasoning_effort: "none" }) }),
  });
  const data = await res.json();
  if (!res.ok) { console.log(slug, res.status, JSON.stringify(data.error).slice(0, 300)); continue; }
  const text = data.choices[0].message.content;
  const svg = text.slice(text.indexOf("<svg"), text.lastIndexOf("</svg>") + 6);
  const tag = model.split("/").pop();
  writeFileSync(`docs/research/groq/svg-${slug}-${tag}.svg`, svg);
  console.log(`${slug} (${model}): ${Date.now() - t0} ms, out ${data.usage.completion_tokens} tokens, ${svg.length} chars, ${(svg.match(/<(path|rect|circle|ellipse|polygon|polyline|line)\b/g) || []).length} shapes`);
  await new Promise((r) => setTimeout(r, 30000));
}
