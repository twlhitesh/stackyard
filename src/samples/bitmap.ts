// A tiny 1-bit drawing kit. Sample stack art is drawn with it, so every picture is original.

import type { Picture } from "../model/types.js";

export class Bitmap {
  bits: Uint8Array;
  constructor(public w = 512, public h = 342) {
    this.bits = new Uint8Array(w * h);
  }
  set(x: number, y: number, v = 1): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.bits[y * this.w + x] = v;
  }
  /** pattern: 0 empty, 1 sparse, 2 checker, 3 dense, 4 solid */
  rect(x: number, y: number, w: number, h: number, pattern = 4, v = 1): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.on(x + i, y + j, pattern)) this.set(x + i, y + j, v);
    return this;
  }
  frame(x: number, y: number, w: number, h: number, t = 2): this {
    this.rect(x, y, w, t).rect(x, y + h - t, w, t).rect(x, y, t, h).rect(x + w - t, y, t, h);
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, t = 1): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.disc(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, (t - 1) / 2 + 0.01);
    return this;
  }
  disc(cx: number, cy: number, r: number, pattern = 4, v = 1): this {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.5 && this.on(x, y, pattern)) this.set(x, y, v);
    return this;
  }
  ring(cx: number, cy: number, r: number, t = 2): this {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d <= r * r && d >= (r - t) ** 2) this.set(x, y);
    }
    return this;
  }
  poly(pts: [number, number][], pattern = 4, v = 1): this {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i]!;
        const [x2, y2] = pts[(i + 1) % pts.length]!;
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k]!); x <= Math.floor(xs[k + 1]!); x++) if (this.on(x, y, pattern)) this.set(x, y, v);
    }
    return this;
  }
  private on(x: number, y: number, p: number): boolean {
    return p >= 4 || (p === 3 && (x + y) % 4 !== 0) || (p === 2 && (x + y) % 2 === 0) || (p === 1 && x % 2 === 0 && y % 2 === 0);
  }
  toPicture(description: string): Picture {
    const rowBytes = Math.ceil(this.w / 8);
    const bytes = new Uint8Array(rowBytes * this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.bits[y * this.w + x]) bytes[y * rowBytes + (x >> 3)]! |= 0x80 >> (x & 7);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { width: this.w, height: this.h, data: btoa(bin), description };
  }
}

/** Deterministic pseudo-random numbers, so pictures are the same every time. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function stars(b: Bitmap, count: number, seed: number, maxY = 150): Bitmap {
  const r = rng(seed);
  for (let i = 0; i < count; i++) b.set(r() * b.w, r() * maxY);
  return b;
}
