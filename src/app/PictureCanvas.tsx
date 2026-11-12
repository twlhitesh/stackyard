import { createContext, useContext, useEffect, useRef } from "react";
import { CARD_W, type Picture } from "../model/types";

/**
 * How many screen pixels one card pixel covers right now (the card's size on the page times the screen's pixel density).
 * The card sets it; a small preview that is not inside a card leaves it at 1.
 */
export const DeviceScale = createContext(1);

/** Decode packed 1-bit rows (1 = black) from base64. */
export function decodePicture(p: Picture): Uint8Array | null {
  try {
    const bin = atob(p.data);
    const rowBytes = Math.ceil(p.width / 8);
    if (bin.length < rowBytes * p.height) return null;
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Picture pixels per card pixel: 2 for the current pictures, 1 for older 512-wide ones. */
export const pictureDensity = (p: Picture): number => Math.max(1, Math.round(p.width / CARD_W));

/**
 * Draws a 1-bit picture so its dots stay sharp at any size. Each picture pixel is first repeated a whole number of times
 * (nearest neighbour, so no grey smears), enough to cover at least one screen pixel; the browser then shrinks that by a
 * small fraction. The result is crisp at 1.5x, 1.8x or 2.7x, and exact where the size is a whole number.
 */
export function PictureCanvas({ picture }: { picture: Picture }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const device = useContext(DeviceScale);
  const k = pictureDensity(picture);
  // screen pixels per picture pixel, rounded up; capped so one canvas never gets huge
  let m = Math.max(1, Math.ceil(device / k - 1e-6));
  while (m > 1 && (picture.width * m > 4096 || picture.height * m > 4096)) m--;

  useEffect(() => {
    const canvas = ref.current;
    const bytes = decodePicture(picture);
    if (!canvas || !bytes) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = picture;
    const img = ctx.createImageData(w, h);
    const rowBytes = Math.ceil(w / 8);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const black = (bytes[y * rowBytes + (x >> 3)]! >> (7 - (x & 7))) & 1;
        const o = (y * w + x) * 4;
        const v = black ? 0 : 255;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
        img.data[o + 3] = 255;
      }
    }
    if (m === 1) {
      ctx.putImageData(img, 0, 0);
      return;
    }
    const small = document.createElement("canvas");
    small.width = w;
    small.height = h;
    small.getContext("2d")!.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, w * m, h * m);
  }, [picture, m]);

  return (
    <canvas
      ref={ref}
      width={picture.width * m}
      height={picture.height * m}
      role="img"
      aria-label={picture.description || "Picture"}
      style={{ width: picture.width / k, height: picture.height / k }}
    />
  );
}
