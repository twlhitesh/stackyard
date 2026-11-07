import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { atkinsonDither, packBits } from "../src/app/dither";

const size = fc.record({ w: fc.integer({ min: 1, max: 40 }), h: fc.integer({ min: 1, max: 40 }) });
const image = size.chain(({ w, h }) => fc.uint8Array({ minLength: w * h, maxLength: w * h }).map((gray) => ({ w, h, gray })));
const flat = (w: number, h: number, v: number) => new Uint8Array(w * h).fill(v);
const blackCount = (bits: Uint8Array) => bits.reduce((n, b) => n + b, 0);

/** Read packBits output back: rows of ceil(w/8) bytes, first pixel in the top bit. */
function unpack(b64: string, w: number, h: number): Uint8Array {
  const bin = Buffer.from(b64, "base64");
  const rowBytes = Math.ceil(w / 8);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = (bin[y * rowBytes + (x >> 3)]! >> (7 - (x & 7))) & 1;
  return out;
}

describe("Atkinson dither", () => {
  it("returns exactly one black-or-white value per pixel", () => {
    fc.assert(
      fc.property(image, fc.integer({ min: -100, max: 100 }), fc.integer({ min: -100, max: 100 }), ({ w, h, gray }, brightness, contrast) => {
        const out = atkinsonDither(gray, w, h, brightness, contrast);
        expect(out.length).toBe(w * h);
        for (const v of out) expect(v === 0 || v === 1).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  it("gives the same answer every time and leaves its input alone", () => {
    fc.assert(
      fc.property(image, ({ w, h, gray }) => {
        const copy = Uint8Array.from(gray);
        const a = atkinsonDither(gray, w, h);
        const b = atkinsonDither(gray, w, h);
        expect(Array.from(a)).toEqual(Array.from(b));
        expect(Array.from(gray)).toEqual(Array.from(copy));
      }),
      { numRuns: 100 },
    );
  });

  it("keeps an all-white picture white and an all-black picture black", () => {
    fc.assert(
      fc.property(size, ({ w, h }) => {
        expect(blackCount(atkinsonDither(flat(w, h, 255), w, h))).toBe(0);
        expect(blackCount(atkinsonDither(flat(w, h, 0), w, h))).toBe(w * h);
      }),
      { numRuns: 100 },
    );
  });

  it("turns mid-gray into roughly half black", () => {
    const w = 64;
    const h = 64;
    const share = blackCount(atkinsonDither(flat(w, h, 128), w, h)) / (w * h);
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
  });

  it("makes darker flat pictures at least roughly as black as lighter ones", () => {
    const w = 48;
    const h = 48;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), (a, b) => {
        const [dark, light] = a <= b ? [a, b] : [b, a];
        const darkShare = blackCount(atkinsonDither(flat(w, h, dark), w, h)) / (w * h);
        const lightShare = blackCount(atkinsonDither(flat(w, h, light), w, h)) / (w * h);
        expect(darkShare).toBeGreaterThanOrEqual(lightShare - 0.02);
      }),
      { numRuns: 100 },
    );
  });

  it("works on a single pixel and on rows narrower than the error spread", () => {
    expect(Array.from(atkinsonDither([0], 1, 1))).toEqual([1]);
    expect(Array.from(atkinsonDither([255], 1, 1))).toEqual([0]);
    expect(atkinsonDither([], 0, 0).length).toBe(0);
  });
});

describe("packBits", () => {
  it("round-trips any black-and-white picture, whatever its width", () => {
    fc.assert(
      fc.property(size, fc.infiniteStream(fc.constantFrom(0, 1)), ({ w, h }, stream) => {
        const bits = Uint8Array.from(stream.take(w * h));
        expect(Array.from(unpack(packBits(bits, w, h), w, h))).toEqual(Array.from(bits));
      }),
      { numRuns: 200 },
    );
  });

  it("uses ceil(w/8) bytes per row, with the first pixel in the top bit", () => {
    const one = new Uint8Array(9 * 2);
    one[0] = 1;
    one[9 + 8] = 1;
    const bytes = Buffer.from(packBits(one, 9, 2), "base64");
    expect(Array.from(bytes)).toEqual([0x80, 0x00, 0x00, 0x80]);
  });

  it("handles pictures bigger than one chunk of the encoder (full card size)", () => {
    const w = 512;
    const h = 342;
    const bits = atkinsonDither(Uint8Array.from({ length: w * h }, (_, i) => (i * 7) % 256), w, h);
    expect(Array.from(unpack(packBits(bits, w, h), w, h))).toEqual(Array.from(bits));
  });
});
