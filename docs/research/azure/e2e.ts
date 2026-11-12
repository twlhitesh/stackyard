// End-to-end check against the real Azure deployments, through the same handlers Vercel runs:
// /api/generate (create) and then /api/draw for each picture. Saves each card as a PNG with its buttons drawn on.
// Cost: one build (about $0.002) plus up to 4 pictures ($0.031 each). Run: npx tsx docs/research/azure/e2e.ts "idea"
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { buildDeps } from "../../../api/_lib/deps";
import { handleDraw, handleGenerate } from "../../../api/_lib/handler";
import type { DrawResponse, GenerateResponse } from "../../../src/ai/protocol";
import type { Card, Picture } from "../../../src/model/types";

const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const deps = buildDeps({ ...env, NODE_ENV: "test" });
const idea = process.argv[2] ?? "A midnight kitchen adventure: a hungry cat, a kettle, a pickle jar. Click things to find three snack ingredients, then make a midnight snack.";
const origin = "http://localhost:5173";
const req = (path: string, body: unknown) => new Request(origin + path, { method: "POST", headers: { origin, host: "localhost:5173", "x-forwarded-for": "127.0.0.9", "content-type": "application/json" }, body: JSON.stringify(body) });

function png(bits: (x: number, y: number) => number, w: number, h: number): Buffer {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = bits(x, y); const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = v >> 16; raw[o + 1] = (v >> 8) & 255; raw[o + 2] = v & 255; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

function save(card: Card, pic: Picture | undefined, file: string) {
  const bytes = pic ? Buffer.from(pic.data, "base64") : null;
  const row = Math.ceil(512 / 8);
  const edges = new Set<number>();
  for (const p of card.parts) {
    const { x, y, w, h } = p.rect;
    for (let i = x; i < x + w; i++) { edges.add(y * 512 + i); edges.add((y + h - 1) * 512 + i); }
    for (let j = y; j < y + h; j++) { edges.add(j * 512 + x); edges.add(j * 512 + x + w - 1); }
  }
  writeFileSync(file, png((x, y) => (edges.has(y * 512 + x) ? 0xe03030 : bytes && bytes[y * row + (x >> 3)]! & (0x80 >> (x & 7)) ? 0 : 0xffffff), 512, 342));
}

const t0 = Date.now();
let body: Record<string, unknown> = { mode: "create", text: idea, adult: true, attempt: 1 };
let res: GenerateResponse;
for (;;) {
  res = (await (await handleGenerate(req("/api/generate", body), deps)).json()) as GenerateResponse;
  if (res.ok || !("retry" in res) || !res.retry) break;
  console.log(`attempt ${res.attempt - 1} had problems:`, res.issues.join(" | "), "\n  answer started:", res.previous.slice(0, 300), "\n  answer ended:", res.previous.slice(-200));
  body = { ...body, attempt: res.attempt, genId: res.genId, token: res.token, feedback: { issues: res.issues, previous: res.previous } };
}
console.log(`generate: ${Date.now() - t0} ms`);
if (!res.ok || res.kind !== "stack") { console.log(JSON.stringify(res).slice(0, 600)); process.exit(1); }
const stack = res.stack;
console.log(`stack "${stack.name}": ${stack.cards.length} cards, attempts ${res.attempts}, ${res.art?.length ?? 0} pictures planned`);
for (const a of res.art ?? []) console.log(`  card ${a.card}: ${a.prompt.slice(0, 110)} | spots: ${a.spots.map((s) => s.what).join("; ")}`);

const t1 = Date.now();
const drawn = await Promise.all((res.art ?? []).map(async (job) => (await (await handleDraw(req("/api/draw", { job, genId: res.genId, adult: true }), deps)).json()) as DrawResponse));
console.log(`draw: ${Date.now() - t1} ms for ${drawn.length} pictures`);
for (const d of drawn) {
  if (!d.ok) { console.log("  draw failed:", d.code, d.message); continue; }
  const card = stack.cards.find((c) => c.id === d.card)!;
  card.picture = d.picture;
  for (const b of d.boxes) { const p = card.parts.find((x) => x.id === b.part); if (p) p.rect = b.rect; }
  console.log(`  card "${card.name}": ${d.boxes.length} spots placed${d.cached ? " (cached)" : ""}`);
}
stack.cards.forEach((c, i) => save(c, c.picture, `docs/research/azure/e2e-card-${i + 1}.png`));
writeFileSync("docs/research/azure/e2e-stack.json", JSON.stringify(stack, (k, v) => (k === "data" ? "<picture>" : v), 1));
console.log("saved docs/research/azure/e2e-card-*.png and e2e-stack.json");

