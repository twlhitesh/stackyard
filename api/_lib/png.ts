// A small PNG reader for the pictures the art model sends back (8-bit, not interlaced).
// Uses Node's own zlib, so the server needs no image library. Returns one gray value (0..255) per pixel.

import { inflateSync } from "node:zlib";

export interface Gray {
  w: number;
  h: number;
  px: Uint8Array;
}

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };

export function decodePngGray(buf: Uint8Array): Gray {
  if (buf.length < 33 || SIG.some((b, i) => buf[i] !== b)) throw new Error("not a PNG");
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat: Uint8Array[] = [];
  for (let p = 8; p + 8 <= buf.length; ) {
    const len = dv.getUint32(p);
    const name = String.fromCharCode(buf[p + 4]!, buf[p + 5]!, buf[p + 6]!, buf[p + 7]!);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (name === "IHDR") {
      w = dv.getUint32(p + 8);
      h = dv.getUint32(p + 12);
      depth = data[8]!;
      type = data[9]!;
      interlace = data[12]!;
    } else if (name === "IDAT") idat.push(data);
    else if (name === "IEND") break;
    p += 12 + len;
  }
  const ch = CHANNELS[type];
  if (!w || !h || w > 4096 || h > 4096 || depth !== 8 || interlace !== 0 || !ch) throw new Error("unsupported PNG");
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  if (raw.length < (stride + 1) * h) throw new Error("short PNG");
  const cur = new Uint8Array(stride);
  const prev = new Uint8Array(stride);
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!;
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch]! : 0;
      const b = prev[i]!;
      const c = i >= ch ? prev[i - ch]! : 0;
      let v = row[i]!;
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = x * ch;
      let g = ch >= 3 ? 0.299 * cur[o]! + 0.587 * cur[o + 1]! + 0.114 * cur[o + 2]! : cur[o]!;
      const alpha = ch === 4 ? cur[o + 3]! : ch === 2 ? cur[o + 1]! : 255;
      if (alpha < 255) g = g * (alpha / 255) + 255 * (1 - alpha / 255); // transparent areas become white paper
      px[y * w + x] = Math.round(g);
    }
    prev.set(cur);
  }
  return { w, h, px };
}

/** Fit a gray picture to w x h by covering (scale to fill, crop the middle), averaging the pixels that fall in each cell. */
export function coverResize(src: Gray, w: number, h: number): Float32Array {
  const s = Math.max(w / src.w, h / src.h);
  const ox = (src.w * s - w) / 2;
  const oy = (src.h * s - h) / 2;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, Math.floor((y + oy) / s)), y1 = Math.min(src.h, Math.max(y0 + 1, Math.floor((y + 1 + oy) / s)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, Math.floor((x + ox) / s)), x1 = Math.min(src.w, Math.max(x0 + 1, Math.floor((x + 1 + ox) / s)));
      let sum = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += src.px[yy * src.w + xx]!; n++; }
      out[y * w + x] = n ? sum / n : 255;
    }
  }
  return out;
}

/** Stretch the tones so the paper is white and the ink is black (2nd and 98th percentile). */
export function stretch(g: Float32Array): Float32Array {
  const hist = new Uint32Array(256);
  for (const v of g) hist[Math.max(0, Math.min(255, Math.round(v)))]!++;
  const lo = percentile(hist, g.length * 0.02), hi = percentile(hist, g.length * 0.98);
  const span = Math.max(1, hi - lo);
  return g.map((v) => Math.max(0, Math.min(255, ((v - lo) / span) * 255)));
}
function percentile(hist: Uint32Array, n: number): number {
  let acc = 0;
  for (let i = 0; i < 256; i++) if ((acc += hist[i]!) >= n) return i;
  return 255;
}
