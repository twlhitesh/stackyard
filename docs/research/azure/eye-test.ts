// Compare ways of asking the vision model where objects are, on flux-kitchen.png (known layout).
// Truth (512x342 card, measured by eye from flux-card.png): kettle ~ 62-128 x 98-160, cat ~ 215-280 x 95-225, jar ~ 335-400 x 120-245.
import { readFileSync } from "node:fs";
const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const url = env.AZURE_AI_ENDPOINT.replace(".services.ai.azure.com", ".openai.azure.com") + "/openai/v1/chat/completions";
const b64 = readFileSync("docs/research/azure/flux-kitchen.png").toString("base64");
const list = "1: the kettle on the stove\n2: the cat\n3: the pickle jar";
for (const [detail, grid] of [["low", 512], ["high", 512], ["high", 1000], ["low", 1000]] as const) {
  const scale = grid === 1000 ? "a grid where the picture is 1000 wide and 1000 high (0,0 is the top-left corner)" : "pixels of a 512 by 342 picture";
  const r = await fetch(url, { method: "POST", headers: { "api-key": env.AZURE_AI_KEY, "Content-Type": "application/json" }, body: JSON.stringify({
    model: process.argv[2] ?? "eye",
    messages: [{ role: "user", content: [{ type: "text", text: `For each numbered object, give the box around it in ${scale}: left x, top y, width w, height h.\n${list}\nJSON only: {"spots":[{"id":1,"x":0,"y":0,"w":0,"h":0}]}` }, { type: "image_url", image_url: { url: `data:image/png;base64,${b64}`, detail } }] }],
    response_format: { type: "json_object" }, max_completion_tokens: 3000, ...(process.argv[2] === "writer" ? { reasoning_effort: "low" } : { temperature: 0 }),
  }) });
  const j: any = await r.json();
  const spots = JSON.parse(j.choices?.[0]?.message?.content ?? '{"spots":[]}').spots as any[];
  const fx = grid === 1000 ? 512 / 1000 : 1, fy = grid === 1000 ? 342 / 1000 : 1;
  console.log(`${detail}/${grid} (${j.usage?.prompt_tokens} in): ` + spots.map((s) => `${s.id}: ${Math.round(s.x * fx)}-${Math.round((s.x + s.w) * fx)} x ${Math.round(s.y * fy)}-${Math.round((s.y + s.h) * fy)}`).join("  "));
}
