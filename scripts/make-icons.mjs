// Makes every icon the site needs from the Stackyard mark (src/app/Brand.tsx: Pip's card in front of two more).
//  - favicon.svg: the mark itself, crisp at any size; browsers that support SVG favicons use it
//  - favicon-32.png, favicon-16.png: hand-placed pixel versions for the tab strip
//  - icon-192.png, icon-512.png: for the web manifest (home screens, app switchers)
//  - icon-maskable-512.png: the same on a full-bleed desk background with the safe-zone padding Android masks need
//  - touch-icon-180.png: the 180 px home-screen icon some phones ask for (opaque, rounded by the phone)
// Run: node scripts/make-icons.mjs   (build-time only; sharp is a dev dependency)
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const P = { ink: "#1e1914", paper: "#fbf6ec", pumpkin: "#f2832e", lantern: "#f6c453", desk: "#15110e" };

/** The mark on a 24 grid (same shapes as Brand.tsx). */
const mark = (stroke = 1.5) => `
  <rect x="9" y="1" width="13" height="16" fill="${P.lantern}" stroke="${P.ink}" stroke-width="${stroke}"/>
  <rect x="5" y="4" width="13" height="16" fill="${P.pumpkin}" stroke="${P.ink}" stroke-width="${stroke}"/>
  <path d="M1 7 H11 L15 11 V23 H1 Z" fill="${P.paper}" stroke="${P.ink}" stroke-width="${stroke}"/>
  <path d="M11 7 V11 H15" fill="none" stroke="${P.ink}" stroke-width="${stroke}"/>
  <rect x="4" y="14" width="2" height="2" fill="${P.ink}"/>
  <rect x="9" y="14" width="2" height="2" fill="${P.ink}"/>
  <rect x="5" y="18" width="5" height="1.5" fill="${P.ink}"/>`;

const svg = (body, { bg, pad = 0, size = 24, round = 0 } = {}) => {
  const v = 24 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${v} ${v}" width="${size}" height="${size}" shape-rendering="crispEdges">${bg ? `<rect x="${-pad}" y="${-pad}" width="${v}" height="${v}" rx="${round}" fill="${bg}"/>` : ""}${body}</svg>`;
};

// the tab-strip SVG: transparent, with a thin light halo so the dark outline still reads on a dark tab bar
writeFileSync("public/favicon.svg", svg(`<g style="paint-order:stroke">${mark(1.5)}</g>`).replace("<svg ", '<svg role="img" aria-label="Stackyard" '));

const png = async (file, s, size) => {
  await sharp(Buffer.from(s), { density: 72 * Math.max(1, size / 24) }).resize(size, size, { kernel: size <= 32 ? "nearest" : "lanczos3" }).png({ compressionLevel: 9 }).toFile(`public/${file}`);
  console.log(file, size);
};
// small sizes: the 24 grid drawn at 2x on a 48 canvas, then cut down with nearest-neighbour, so edges land on pixels
await png("favicon-32.png", svg(mark(2), { size: 48 }), 32);
await png("favicon-16.png", svg(mark(2), { size: 48 }), 16);
await png("icon-192.png", svg(mark(), { bg: P.desk, pad: 3, size: 192, round: 5 }), 192);
await png("icon-512.png", svg(mark(), { bg: P.desk, pad: 3, size: 512, round: 5 }), 512);
// maskable: Android may cut it to a circle, so the mark sits inside the middle 80% (the safe zone)
await png("icon-maskable-512.png", svg(mark(), { bg: P.desk, pad: 7, size: 512 }), 512);
await png("touch-icon-180.png", svg(mark(), { bg: P.desk, pad: 4, size: 180 }), 180);
