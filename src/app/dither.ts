// Atkinson dithering: the error-diffusion method Bill Atkinson designed for the original Macintosh.
// Only 6/8 of the error is passed on, which keeps highlights and shadows clean.

/** gray: 0..255 per pixel. Returns one byte per pixel, 1 = black, 0 = white. */
export function atkinsonDither(gray: ArrayLike<number>, w: number, h: number, brightness = 0, contrast = 0): Uint8Array {
  const buf = new Float32Array(w * h);
  const k = 1 + contrast / 100;
  for (let i = 0; i < buf.length; i++) buf[i] = (gray[i]! - 128) * k + 128 + brightness * 1.28;
  const out = new Uint8Array(w * h);
  const spread = (x: number, y: number, e: number) => {
    if (x >= 0 && x < w && y < h) buf[y * w + x]! += e;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const old = buf[y * w + x]!;
      const val = old < 128 ? 0 : 255;
      out[y * w + x] = val === 0 ? 1 : 0;
      const e = (old - val) / 8;
      spread(x + 1, y, e);
      spread(x + 2, y, e);
      spread(x - 1, y + 1, e);
      spread(x, y + 1, e);
      spread(x + 1, y + 1, e);
      spread(x, y + 2, e);
    }
  }
  return out;
}

/** Pack one-byte-per-pixel bits (1 = black) into rows of 8 pixels per byte, as base64. */
export function packBits(bits: Uint8Array, w: number, h: number): string {
  const rowBytes = Math.ceil(w / 8);
  const bytes = new Uint8Array(rowBytes * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bits[y * w + x]) bytes[y * rowBytes + (x >> 3)]! |= 0x80 >> (x & 7);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
