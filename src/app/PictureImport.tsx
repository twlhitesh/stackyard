import { useEffect, useRef, useState } from "react";
import { CARD_H, CARD_W, PICTURE_SCALE } from "../model/types";
const FULL_W = CARD_W * PICTURE_SCALE;
const FULL_H = CARD_H * PICTURE_SCALE;
import { atkinsonDither, packBits } from "./dither";
import type { Workspace } from "./store";
import { Window } from "./Window";

const MAX_BYTES = 10 * 1024 * 1024;

export function PictureImport({ ws }: { ws: Workspace }) {
  const [gray, setGray] = useState<Uint8Array | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [desc, setDesc] = useState("");
  const [error, setError] = useState("");
  const [target, setTarget] = useState<"card" | "background">(ws.bgEditing ? "background" : "card");
  const preview = useRef<HTMLCanvasElement>(null);
  const bits = useRef<Uint8Array | null>(null);
  const close = () => {
    ws.panels.picture = false;
    ws.emit();
  };

  async function choose(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > MAX_BYTES) return setError("That image is over 10 MB. Choose a smaller one.");
    try {
      const bmp = await createImageBitmap(file);
      const s = Math.min(FULL_W / bmp.width, FULL_H / bmp.height, 1);
      const w = Math.max(1, Math.round(bmp.width * s));
      const h = Math.max(1, Math.round(bmp.height * s));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const g = new Uint8Array(w * h);
      for (let i = 0; i < g.length; i++) g[i] = Math.round(0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!);
      setGray(g);
      setSize({ w, h });
    } catch {
      setError("Couldn't read that image. Try a PNG, JPEG, GIF or WebP file.");
    }
  }

  useEffect(() => {
    if (!gray) return;
    const out = atkinsonDither(gray, size.w, size.h, brightness, contrast);
    bits.current = out;
    const c = preview.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(size.w, size.h);
    for (let i = 0; i < out.length; i++) {
      const v = out[i] ? 0 : 255;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [gray, size, brightness, contrast]);

  const place = () => {
    if (!bits.current) return;
    // centre the picture on a full white bitmap the shape of the card
    const full = new Uint8Array(FULL_W * FULL_H);
    const ox = Math.floor((FULL_W - size.w) / 2);
    const oy = Math.floor((FULL_H - size.h) / 2);
    for (let y = 0; y < size.h; y++) for (let x = 0; x < size.w; x++) full[(y + oy) * FULL_W + x + ox] = bits.current[y * size.w + x]!;
    const picture = { width: FULL_W, height: FULL_H, data: packBits(full, FULL_W, FULL_H), description: desc.trim().slice(0, 500) };
    const cardId = ws.cardId;
    ws.edit((s) => {
      if (target === "background") {
        const bg = s.backgrounds.find((b) => b.id === s.cards.find((c) => c.id === cardId)!.background)!;
        bg.picture = picture;
      } else s.cards.find((c) => c.id === cardId)!.picture = picture;
    });
    close();
  };

  return (
    <Window title="Add a picture" onClose={close} width={560} x={100} y={50}>
      <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Choose a picture" onChange={(e) => void choose(e.target.files?.[0])} />
      {error && <p role="alert">{error}</p>}
      {gray && (
        <>
          <div style={{ overflow: "auto", maxHeight: 260, border: "2px solid #000" }}>
            <canvas ref={preview} width={size.w} height={size.h} style={{ imageRendering: "auto", display: "block", width: size.w / PICTURE_SCALE, height: size.h / PICTURE_SCALE }} aria-label="Preview of the black and white picture" role="img" />
          </div>
          <label className="row"><span>Brightness</span><input type="range" min={-100} max={100} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} /></label>
          <label className="row"><span>Contrast</span><input type="range" min={-100} max={100} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} /></label>
          <label className="row"><span>Describe it</span><input className="txt" value={desc} maxLength={500} placeholder="For people who use a screen reader" onChange={(e) => setDesc(e.target.value)} /></label>
          <label className="row"><span>Put it on</span>
            <select className="txt" value={target} onChange={(e) => setTarget(e.target.value as "card" | "background")}><option value="card">this card</option><option value="background">the background (every card with it)</option></select>
          </label>
        </>
      )}
      <p className="hint">The picture is turned black and white in your browser and never leaves it.</p>
      <div className="win-actions">
        <button className="push" onClick={close}>Cancel</button>
        <button className="push default" disabled={!gray} onClick={place}>Place picture</button>
      </div>
    </Window>
  );
}
