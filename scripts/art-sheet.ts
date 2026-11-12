// Contact sheet of the sample art in src/samples/art/ (with hotspot boxes in red), for review.
// Run: npx tsx scripts/art-sheet.ts  ->  <system temp folder>/stackyard-art-sheet.png (a review aid, never committed)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";

const files = readdirSync("src/samples/art").filter((f) => f.endsWith(".json")).sort();
const cols = 3, W = 512, H = 342, G = 8;
const rows = Math.ceil(files.length / cols);
const SW = cols * (W + G) + G, SH = rows * (H + G) + G;
const rgb = new Uint8Array(SW * SH * 3).fill(128);
files.forEach((f, i) => {
  const { picture, boxes } = JSON.parse(readFileSync(`src/samples/art/${f}`, "utf8"));
  const bytes = Buffer.from(picture.data, "base64"), row = Math.ceil(W / 8);
  const ox = G + (i % cols) * (W + G), oy = G + Math.floor(i / cols) * (H + G);
  const set = (x: number, y: number, r: number, g: number, b: number) => { const o = ((oy + y) * SW + ox + x) * 3; rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = bytes[y * row + (x >> 3)]! & (0x80 >> (x & 7)) ? 0 : 255; set(x, y, v, v, v); }
  for (const r of Object.values(boxes) as { x: number; y: number; w: number; h: number }[]) {
    for (let x = r.x; x < r.x + r.w; x++) { set(x, r.y, 230, 40, 40); set(x, r.y + r.h - 1, 230, 40, 40); }
    for (let y = r.y; y < r.y + r.h; y++) { set(r.x, y, 230, 40, 40); set(r.x + r.w - 1, y, 230, 40, 40); }
  }
});
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((SW * 3 + 1) * SH);
for (let y = 0; y < SH; y++) Buffer.from(rgb.buffer, y * SW * 3, SW * 3).copy(raw, y * (SW * 3 + 1) + 1);
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(SW); ihdr.writeUInt32BE(SH, 4); ihdr[8] = 8; ihdr[9] = 2;
const out = join(tmpdir(), "stackyard-art-sheet.png");
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
console.log(files.join(", "));

console.log(`wrote ${out}`);
