// Cuts the hanging composer's photographs (scripts/desk-photos.ts branch:2 and slate:1) out of their black
// backgrounds into public/desk/branch.webp and public/desk/slate.webp, and writes src/app/disc/hangArt.ts with what
// the scene needs: the branch's underside along its length (where the strings are tied), and the slate's screw
// eyes and writing surface. The branch is mirrored so it reaches in from the right edge of the desk.
// Run: node scripts/hang-cut.mjs   (build-time only; sharp is a dev dependency and is not shipped)
import { writeFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";

const RAW = "docs/research/desk-art/raw";
const OUT = "public/desk";
mkdirSync(OUT, { recursive: true });

async function rgba(file, flip = false) {
  let img = sharp(file).ensureAlpha();
  if (flip) img = img.flop();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
const px = (img, x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
const lum = (img, x, y) => { const [r, g, b] = px(img, x, y); return 0.3 * r + 0.59 * g + 0.11 * b; };

/** Alpha from brightness against a black background, with a soft ramp so thin twigs and leaf tips keep their edges. */
function keyOut(img, lo, hi) {
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const i = (y * img.w + x) * 4;
    const v = Math.max(img.data[i], img.data[i + 1], img.data[i + 2]);
    img.data[i + 3] = Math.round(255 * Math.max(0, Math.min(1, (v - lo) / (hi - lo))));
  }
}
async function save(img, name, width, crop) {
  const { left, top, w, h } = crop;
  const height = Math.round((h * width) / w);
  await sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } })
    .extract({ left, top, width: w, height: h })
    .resize(width, height, { kernel: "lanczos3" })
    .webp({ quality: 88, alphaQuality: 92 })
    .toFile(`${OUT}/${name}.webp`);
  return { width, height, k: width / w };
}

// ---------- the branch ----------
const br = await rgba(`${RAW}/branch-2.png`, true);
// the bark is grey-brown and fairly dark; the leaves are orange. The underside of the bark at each column is the
// lowest bark pixel in a run that starts near the branch's middle band (leaves hang below, twigs stick up above).
const isBark = (x, y) => { const [r, g, b] = px(br, x, y); const v = Math.max(r, g, b); return v > 38 && r - b < 60; };
let bx0 = br.w, bx1 = -1, by0 = br.h, by1 = -1;
for (let y = 0; y < br.h; y++) for (let x = 0; x < br.w; x++) if (Math.max(...px(br, x, y)) > 30) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
// the band where the bark is: the rows with the most bark pixels
const rows = Array.from({ length: br.h }, (_, y) => { let n = 0; for (let x = 0; x < br.w; x += 4) if (isBark(x, y)) n++; return n; });
const peak = rows.indexOf(Math.max(...rows));
const under = [];
const STEP = 16;
for (let x = 0; x < br.w; x += STEP) {
  // walk down from the band's middle while it is bark
  let y = peak, seen = false;
  for (let yy = Math.max(0, peak - 120); yy < Math.min(br.h, peak + 160); yy++) if (isBark(x, yy)) { seen = true; break; }
  if (!seen) { under.push(null); continue; }
  let top = -1;
  for (let yy = Math.max(0, peak - 120); yy < Math.min(br.h, peak + 160); yy++) if (isBark(x, yy)) { top = yy; break; }
  y = top;
  while (y < br.h - 1 && isBark(x, y + 1)) y++;
  under.push(y);
}
keyOut(br, 14, 54);
const bcrop = { left: Math.max(0, bx0 - 4), top: Math.max(0, by0 - 4), w: Math.min(br.w, bx1 + 5) - Math.max(0, bx0 - 4), h: Math.min(br.h, by1 + 5) - Math.max(0, by0 - 4) };
const B = await save(br, "branch", 1600, bcrop);
// the underside, in the cut-out's pixels, every 8 output pixels; gaps filled from their neighbours
const raw = under.map((y, i) => ({ x: (i * STEP - bcrop.left) * B.k, y: y === null ? null : (y - bcrop.top) * B.k })).filter((p) => p.x >= 0 && p.x <= B.width);
for (let i = 0; i < raw.length; i++) if (raw[i].y === null) { const a = raw.slice(0, i).reverse().find((p) => p.y !== null); const b = raw.slice(i).find((p) => p.y !== null); raw[i].y = a && b ? (a.y + b.y) / 2 : (a ?? b).y; }
const underside = raw.map((p) => [Math.round(p.x), Math.round(p.y)]);

// ---------- the slate ----------
const sl = await rgba(`${RAW}/slate-1.png`);
const isWood = (x, y) => { const [r, g, b] = px(sl, x, y); return r > 90 && r > b + 40; };
// the frame's box
let fx0 = sl.w, fx1 = -1, fy0 = sl.h, fy1 = -1;
for (let y = 0; y < sl.h; y += 2) for (let x = 0; x < sl.w; x += 2) if (isWood(x, y)) {
  // ignore the small screw eyes: a frame row has a long run of wood
  let run = 0;
  for (let k = 0; k < 40 && x + k < sl.w; k++) if (isWood(x + k, y)) run++;
  if (run < 36) continue;
  fx0 = Math.min(fx0, x); fx1 = Math.max(fx1, x + 40); fy0 = Math.min(fy0, y); fy1 = Math.max(fy1, y);
}
// the writing surface: from the middle, walk out until wood
const mx = Math.round((fx0 + fx1) / 2), my = Math.round((fy0 + fy1) / 2);
let sx0 = mx, sx1 = mx, sy0 = my, sy1 = my;
while (sx0 > fx0 && !isWood(sx0 - 1, my)) sx0--;
while (sx1 < fx1 && !isWood(sx1 + 1, my)) sx1++;
while (sy0 > fy0 && !isWood(mx, sy0 - 1)) sy0--;
while (sy1 < fy1 && !isWood(mx, sy1 + 1)) sy1++;
// the screw eyes: brass, above the frame, one in each half
const eyes = [];
for (const [a, b] of [[0, mx], [mx, sl.w]]) {
  let n = 0, ex = 0, ey = 0, top = sl.h;
  for (let y = 0; y < fy0; y++) for (let x = a; x < b; x++) { const [r, g, bb] = px(sl, x, y); if (r > 110 && g > 80 && r > bb + 40) { n++; ex += x; ey += y; top = Math.min(top, y); } }
  eyes.push(n ? { x: ex / n, y: top + 2 } : { x: a + (b - a) / 2, y: fy0 });
}
keyOut(sl, 10, 40);
const top = Math.max(0, Math.round(Math.min(...eyes.map((e) => e.y))) - 6);
const scrop = { left: Math.max(0, fx0 - 8), top, w: Math.min(sl.w, fx1 + 8) - Math.max(0, fx0 - 8), h: Math.min(sl.h, fy1 + 10) - top };
const SL = await save(sl, "slate", 1000, scrop);
const sp = (x, y) => [Math.round((x - scrop.left) * SL.k), Math.round((y - scrop.top) * SL.k)];
const [ax, ay] = sp(sx0, sy0), [bx, by] = sp(sx1, sy1);

const ts = `// Generated by scripts/hang-cut.mjs from the branch and slate photographs. Do not edit by hand.
// Measurements are in pixels of the cut-out pictures.
export const BRANCH = {
  src: "/desk/branch.webp",
  width: ${B.width},
  height: ${B.height},
  /** the underside of the bark, as [x, y] points left to right: where a string can be tied */
  underside: ${JSON.stringify(underside)} as [number, number][],
} as const;

export const SLATE = {
  src: "/desk/slate.webp",
  width: ${SL.width},
  height: ${SL.height},
  /** the two brass screw eyes the strings go through */
  eyes: ${JSON.stringify(eyes.map((e) => sp(e.x, e.y)))} as [number, number][],
  /** the dark writing surface inside the frame */
  surface: { x: ${ax}, y: ${ay}, w: ${bx - ax}, h: ${by - ay} },
} as const;
`;
writeFileSync("src/app/disc/hangArt.ts", ts);
console.log({ branch: [B.width, B.height], peak, slate: [SL.width, SL.height], eyes: eyes.map((e) => sp(e.x, e.y)), surface: [ax, ay, bx - ax, by - ay], frame: [fx0, fx1, fy0, fy1] });
