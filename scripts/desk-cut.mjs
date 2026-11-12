// Cuts the generated desk photographs (scripts/desk-photos.ts) into the layers the desk scene animates:
//  - drive-housing.webp: the steel cover and the front bezel, with its side wings; everything else transparent
//  - drive-tray.webp: the tray and its front lip, which slides up under the housing
//  - disc-*.webp: each blank disc cut out round, with the centre hole punched through
// Also writes src/app/disc/deskArt.ts with the measurements the scene needs.
// Run: node scripts/desk-cut.mjs   (build-time only; sharp is a dev dependency and is not shipped)
import { writeFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";

const RAW = "docs/research/desk-art/raw";
const OUT = "public/desk";
mkdirSync(OUT, { recursive: true });

async function rgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
const lum = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];

/** Per row, the first and last pixel brighter than `t`, with a small inset so the black edge does not show. */
function rowSpans(img, y0, y1, t) {
  const spans = [];
  for (let y = y0; y < y1; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < img.w; x++) if (lum(img.data, (y * img.w + x) * 4) > t) { if (l < 0) l = x; r = x; }
    spans.push([l, r]);
  }
  return spans;
}

async function slice(img, y0, y1, keep, name) {
  const w = img.w, h = y1 - y0;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + y0) * w + x) * 4, di = (y * w + x) * 4;
    img.data.copy(out, di, si, si + 4);
    out[di + 3] = keep(x, y + y0) ? 255 : 0;
  }
  // soften the cut edge by one pixel
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 86, alphaQuality: 90 }).toFile(`${OUT}/${name}.webp`);
  console.log(name, w, "x", h);
}

// ---------- the drive ----------
const drive = await rgba(`${RAW}/drive-2.png`);
const BEZEL_BOTTOM = 636; // where the tray comes out from under the bezel
const spans = rowSpans(drive, 0, drive.h, 26);
const inside = (x, y) => { const [l, r] = spans[y] ?? [-1, -1]; return l >= 0 && x >= l + 1 && x <= r - 1; };
// the housing: everything above the bezel's lower edge, plus the bezel's side wings that hug the tray
await slice(drive, 0, 790, (x, y) => inside(x, y) && (y < BEZEL_BOTTOM || x < 166 || x > 846), "drive-housing");
// the tray: from a little under the bezel to the bottom of the lip
await slice(drive, 600, 1478, (x, y) => inside(x, y) && (y >= BEZEL_BOTTOM - 8 || (x >= 166 && x <= 846)), "drive-tray");

// find the spindle (the brightest spot near the middle of the tray) and the lip
let best = [0, 0, 0];
for (let y = 880; y < 1010; y++) for (let x = 440; x < 600; x++) { const v = lum(drive.data, (y * drive.w + x) * 4); if (v > best[0]) best = [v, x, y]; }
let lip = 0;
for (let y = 1300; y < 1478; y++) if (lum(drive.data, (y * drive.w + 512) * 4) > 150) { lip = y; break; }
const trayL = spans[1000][0], trayR = spans[1000][1];

// ---------- the discs ----------
// the 2048 x 2048 takes (desk-photos.ts name:hd:px2048), cut down to 1024 so they stay sharp when held
const DISCS = { white: "white-hd", silver: "silver-hd", gold: "gold-hd", blue: "blue-hd" };
const discInfo = {};
for (const [name, file] of Object.entries(DISCS)) {
  const img = await rgba(`${RAW}/${file}.png`);
  // the disc's edge along a line through the middle: the first and last run of 4 bright pixels (stray light is shorter)
  const L = (x, y) => lum(img.data, (y * img.w + x) * 4);
  const edges = (get, n) => {
    let a = -1, b = -1;
    for (let i = 0; i < n - 4; i++) if ([0, 1, 2, 3].every((k) => get(i + k) > 48)) { a = i; break; }
    for (let i = n - 1; i > 4; i--) if ([0, 1, 2, 3].every((k) => get(i - k) > 48)) { b = i; break; }
    return [a, b];
  };
  void edges;
  // the background is not quite black on every take: the edge is where it gets clearly brighter than the corners
  const corner = [[8, 8], [img.w - 9, 8], [8, img.h - 9], [img.w - 9, img.h - 9]].map(([x, y]) => L(x, y)).sort((p, q) => p - q);
  const T = Math.max(48, corner[2] + 40);
  // the disc's box: rows and columns that hold a long bright run (stray light and dust are shorter)
  let x0 = img.w, x1 = -1, y0 = img.h, y1 = -1;
  const RUN = Math.round(img.w / 64);
  for (let y = 0; y < img.h; y += 2) {
    let run = 0;
    for (let x = 0; x < img.w; x++) {
      if (L(x, y) > T) {
        if (++run === RUN) { x0 = Math.min(x0, x - RUN + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (run >= RUN) x1 = Math.max(x1, x);
      } else run = 0;
    }
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let r = Math.min(x1 - x0, y1 - y0) / 2;
  console.log(name, "box", x0, x1, y0, y1);
  // trim the very edge: it holds the photo's dark rim and any light from the background
  r = r * 0.985 - 2;
  // 1024 across: sharp when a held disc is shown at 250 CSS pixels on a 2x screen, and a little enlarged
  const S = 1024, R = S / 2;
  const crop = await sharp(`${RAW}/${file}.png`).extract({ left: Math.round(cx - r), top: Math.round(cy - r), width: Math.round(2 * r), height: Math.round(2 * r) }).resize(S, S, { kernel: "lanczos3" }).ensureAlpha().raw().toBuffer();
  // round cut-out with a soft one-pixel edge, and the hole (15 mm of 120 mm: 12.5% of the diameter) punched through
  const HOLE = 0.128 * R;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x + 0.5 - R, y + 0.5 - R);
    const outer = Math.max(0, Math.min(1, R - 1 - d));
    const hole = Math.max(0, Math.min(1, d - HOLE));
    crop[(y * S + x) * 4 + 3] = Math.round(255 * Math.min(outer, hole));
  }
  await sharp(crop, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 92, alphaQuality: 95, smartSubsample: true }).toFile(`${OUT}/disc-${name}.webp`);
  discInfo[name] = { file: `/desk/disc-${name}.webp` };
  console.log("disc", name, Math.round(r));
}

const ts = `// Generated by scripts/desk-cut.mjs from the desk photographs. Do not edit by hand.
// Measurements are in pixels of the original drive photograph (${drive.w} x ${drive.h}).
export const DRIVE = {
  width: ${drive.w},
  height: ${drive.h},
  housing: { src: "/desk/drive-housing.webp", top: 0, height: 790 },
  tray: { src: "/desk/drive-tray.webp", top: 600, height: ${1478 - 600} },
  /** the spindle, where a seated disc's centre goes */
  spindle: { x: ${best[1]}, y: ${best[2]} },
  /** the tray's left and right edges, and the top of its front lip */
  trayLeft: ${trayL},
  trayRight: ${trayR},
  lipTop: ${lip},
  bezelBottom: ${BEZEL_BOTTOM},
} as const;

export const DISC_PHOTOS = ${JSON.stringify(discInfo, null, 2)} as const;
export type DiscPhoto = keyof typeof DISC_PHOTOS;
`;
writeFileSync("src/app/disc/deskArt.ts", ts);
console.log({ spindle: best, lip, trayL, trayR });
