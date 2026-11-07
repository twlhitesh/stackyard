import { useEffect, useRef } from "react";
import type { Picture } from "../model/types";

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

export function PictureCanvas({ picture }: { picture: Picture }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const bytes = decodePicture(picture);
    if (!canvas || !bytes) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(picture.width, picture.height);
    const rowBytes = Math.ceil(picture.width / 8);
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        const black = (bytes[y * rowBytes + (x >> 3)]! >> (7 - (x & 7))) & 1;
        const o = (y * picture.width + x) * 4;
        const v = black ? 0 : 255;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [picture]);
  return <canvas ref={ref} width={picture.width} height={picture.height} role="img" aria-label={picture.description || "Picture"} style={{ width: picture.width, height: picture.height }} />;
}
