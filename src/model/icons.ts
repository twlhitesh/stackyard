// Icons a button can show (the button's `icon` property). They are pure black and white, so a card
// with icons is still 1-bit. Pip's frames are drawn by hand; the others are drawn with simple shapes
// and get a one-pixel black outline automatically.

export interface IconArt {
  w: number;
  h: number;
  /** one value per pixel: 0 clear, 1 black, 2 white */
  px: Uint8Array;
}

const SIZE = 16;

function grid(rows: string[]): IconArt {
  const px = new Uint8Array(SIZE * SIZE);
  rows.forEach((r, y) => [...r].forEach((ch, x) => (px[y * SIZE + x] = ch === "k" ? 1 : ch === "w" ? 2 : 0)));
  return { w: SIZE, h: SIZE, px };
}

const PIP_TOP = ["..kkkkkkkkk.....", "..kwwwwwwwkk....", "..kwwwwwwwkwk...", "..kwwwwwwwkkkk..", "..kwwwwwwwwwwk.."];
const PIP_EYES = ["..kwwkwwwwkwwk..", "..kwwkwwwwkwwk..", "..kwwwwwwwwwwk.."];
const SMILE = ["..kwwkwwwwkwwk..", "..kwwwkkkkwwwk.."];
const OPEN_MOUTH = ["..kwwwkkkkwwwk..", "..kwwwkwwkwwwk.."];
const BODY_END = ["..kwwwwwwwwwwk..", "..kkkkkkkkkkkk.."];
const LEGS = ["....k.....k.....", "....k.....k.....", "...kk.....kk....", "................"];
const WALK1 = ["...k.......k....", "..k........k....", ".kk........kk...", "................"];
const WALK2 = ["....k.....k.....", ".....k...k......", "....kk..kk......", "................"];

/** Put a pixel on top of a grid icon (used for arms). */
function withPixels(art: IconArt, pts: [number, number][]): IconArt {
  const px = art.px.slice();
  for (const [x, y] of pts) px[y * SIZE + x] = 1;
  return { ...art, px };
}

const pip = grid([...PIP_TOP, ...PIP_EYES, ...SMILE, ...BODY_END, ...LEGS]);

/** A tiny pen for shape icons: fill with white, then outline every white pixel that touches the outside. */
class Pen {
  px = new Uint8Array(SIZE * SIZE);
  set(x: number, y: number, v: number) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) this.px[y * SIZE + x] = v;
  }
  rect(x: number, y: number, w: number, h: number, v = 2) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, v);
    return this;
  }
  disc(cx: number, cy: number, r: number, v = 2) {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.set(x, y, v);
    return this;
  }
  poly(pts: [number, number][], v = 2) {
    for (let y = 0; y < SIZE; y++) {
      const xs: number[] = [];
      pts.forEach(([x1, y1], i) => {
        const [x2, y2] = pts[(i + 1) % pts.length]!;
        const yy = y + 0.5;
        if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) xs.push(x1 + ((yy - y1) / (y2 - y1)) * (x2 - x1));
      });
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k]! - 0.5); x <= Math.floor(xs[k + 1]! - 0.5); x++) this.set(x, y, v);
    }
    return this;
  }
  /** Black outline around the white shape, then black details on top. */
  done(details: (p: Pen) => void = () => undefined): IconArt {
    const out = this.px.slice();
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        if (this.px[y * SIZE + x] !== 2) continue;
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const nx = x + dx!;
          const ny = y + dy!;
          return nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || this.px[ny * SIZE + nx] === 0;
        });
        if (edge) out[y * SIZE + x] = 1;
      }
    this.px = out;
    details(this);
    return { w: SIZE, h: SIZE, px: this.px };
  }
}

const pen = () => new Pen();

export const CARD_ICONS: Record<string, IconArt> = {
  pip,
  "pip-wave": withPixels(pip, [[14, 6], [15, 5], [15, 4], [1, 7], [0, 8]]),
  "pip-cheer": grid([...PIP_TOP, ...PIP_EYES, ...OPEN_MOUTH, ...BODY_END, ...LEGS].map((r, y) => (y >= 4 && y <= 6 ? (y === 4 ? "k" + r.slice(1, 15) + "k" : y === 5 ? ".k" + r.slice(2, 14) + "k." : r) : r))),
  "pip-walk1": grid([...PIP_TOP, ...PIP_EYES, ...SMILE, ...BODY_END, ...WALK1]),
  "pip-walk2": grid([...PIP_TOP, ...PIP_EYES, ...SMILE, ...BODY_END, ...WALK2]),
  ghost: pen().disc(8, 7, 6).rect(2, 7, 12, 7).rect(4, 13, 2, 1, 0).rect(10, 13, 2, 1, 0).done((p) => p.rect(5, 6, 2, 2, 1).rect(9, 6, 2, 2, 1).rect(7, 10, 2, 1, 1)),
  key: pen().disc(4.5, 8, 4).rect(8, 7, 7, 3).rect(11, 10, 1, 2).rect(13, 10, 2, 3).done((p) => p.disc(4.5, 8, 1.2, 0)),
  star: pen().poly([[8, 0.5], [10, 6], [15.5, 6], [11, 9.5], [12.8, 15], [8, 11.6], [3.2, 15], [5, 9.5], [0.5, 6], [6, 6]]).done(),
  heart: pen().disc(4.8, 5.5, 3.6).disc(11.2, 5.5, 3.6).poly([[1.2, 6.5], [14.8, 6.5], [8, 14.5]]).done(),
  moon: pen().disc(8, 8, 6.5).disc(11.5, 5.5, 5, 0).done(),
  planet: pen().disc(8, 8, 5).done((p) => {
    for (let x = 0; x < SIZE; x++) p.set(x, Math.round(11 - x * 0.45), 1);
  }),
  house: pen().poly([[0.5, 8], [8, 0.8], [15.5, 8]]).rect(2, 8, 12, 7).done((p) => p.rect(7, 10, 2, 5, 1).rect(4, 9, 2, 2, 1).rect(10, 9, 2, 2, 1)),
  book: pen().rect(1, 3, 14, 11).done((p) => {
    p.rect(8, 3, 1, 11, 1);
    for (const y of [6, 8, 10]) p.rect(3, y, 4, 1, 1).rect(10, y, 4, 1, 1);
  }),
  lantern: pen().rect(5, 4, 6, 9).rect(4, 13, 8, 2).rect(6, 1, 4, 1).done((p) => p.rect(7, 5, 2, 7, 1).rect(6, 0, 4, 1, 1).rect(5, 1, 1, 3, 1).rect(10, 1, 1, 3, 1)),
  note: pen().disc(4.5, 12, 2.6).disc(11.5, 10.5, 2.6).rect(6, 2, 1, 10).rect(13, 1, 1, 10).rect(6, 1, 8, 2).done(),
  check: pen().poly([[1, 8], [4, 5], [6.5, 8], [12.5, 1.5], [15.5, 4.5], [6.5, 14]]).done(),
  "arrow-right": pen().poly([[1, 6], [8, 6], [8, 2], [15, 8], [8, 14], [8, 10], [1, 10]]).done(),
  "arrow-left": pen().poly([[15, 6], [8, 6], [8, 2], [1, 8], [8, 14], [8, 10], [15, 10]]).done(),
};

export const ICON_NAMES = Object.keys(CARD_ICONS);

/** Runs of one color in each row, for drawing an icon as a few rectangles. */
export function iconRuns(art: IconArt): { x: number; y: number; w: number; black: boolean }[] {
  const runs: { x: number; y: number; w: number; black: boolean }[] = [];
  for (let y = 0; y < art.h; y++)
    for (let x = 0; x < art.w; x++) {
      const v = art.px[y * art.w + x]!;
      if (!v) continue;
      let w = 1;
      while (x + w < art.w && art.px[y * art.w + x + w] === v) w++;
      runs.push({ x, y, w, black: v === 1 });
      x += w - 1;
    }
  return runs;
}
