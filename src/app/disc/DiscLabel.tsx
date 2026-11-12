// A disc, as a photograph with a label designed for a circle. The disc photos were generated for Stackyard
// (scripts/desk-photos.ts, 2048 px takes) and cut out by scripts/desk-cut.mjs; the label is drawn on top here.
//  - "pressed" (the examples): the stack's own 1-bit picture printed across the white printable ring, a coloured band
//    round the edge, and the name set along the bottom of the band.
//  - "burned" (yours, with a picture): the picture printed on the top half; the name handwritten below in marker.
//  - "marker" (yours, without a picture): a recordable disc with the name handwritten on it, like a CD-R.
//  - "blank": the blue disc for building by hand, with "make your own" in silver paint pen.
//
// Each label is drawn ONCE into a 1024 x 1024 canvas and shown as a plain image. A live SVG with blend modes gets
// re-rasterized at a low resolution while it is dragged, tilted and scaled, which is what made held discs look soft;
// one high-resolution bitmap stays sharp under any transform. The 1-bit picture is enlarged with nearest-neighbour
// sampling first, so its dots print crisply instead of smearing into grey.

import { memo, useEffect, useState } from "react";
import type { Picture, Stack } from "../../model/types";
import { decodePicture } from "../PictureCanvas";
import { DISC_PHOTOS, type DiscPhoto } from "./deskArt";

export type LabelKind = "pressed" | "burned" | "marker" | "blank";

const N = 1024; // the bitmap's size; the label is designed on a 1000-unit square
const K = N / 1000;

/** The first picture a stack shows: its first card's, else that card's background's, else any card's. */
export function stackPicture(s: Stack | undefined): Picture | undefined {
  if (!s) return undefined;
  const first = s.cards[0];
  const bg = first && s.backgrounds.find((b) => b.id === first.background);
  return first?.picture ?? bg?.picture ?? s.cards.find((c) => c.picture)?.picture ?? s.backgrounds.find((b) => b.picture)?.picture;
}

/** Bands dark enough to need light lettering. */
const DARK = new Set(["#4a3d6e", "#1b1530", "#6b5f57", "#2b2f6e"]);

/** Which recordable disc a hand-made stack is written on: picked from its key, so it never changes. */
export function photoFor(key: string): DiscPhoto {
  let h = 0;
  for (const c of key) h = (h * 33 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 2 ? "gold" : "silver";
}

interface Props {
  kind: LabelKind;
  name: string;
  /** small print along the top of the band, or under the handwriting */
  note?: string;
  stack?: Stack;
  tint?: string;
  photo?: DiscPhoto;
}

// ---------- loading what the drawing needs ----------
const photos = new Map<string, Promise<HTMLImageElement | null>>();
function photo(src: string): Promise<HTMLImageElement | null> {
  let p = photos.get(src);
  if (!p) {
    p = new Promise((ok) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = src;
    });
    photos.set(src, p);
  }
  return p;
}

let fontsReady: Promise<unknown> | null = null;
const fonts = () =>
  (fontsReady ??= Promise.all(['80px "Permanent Marker"', '80px "Pixelify Sans"', 'bold 40px "Atkinson Hyperlegible"'].map((f) => document.fonts?.load(f).catch(() => null))).then(() => document.fonts?.ready));

/** The 1-bit picture as ink on paper, enlarged three times with hard pixel edges. Nearly blank pictures give null. */
const inks = new WeakMap<Picture, HTMLCanvasElement | null>();
function ink(p: Picture): HTMLCanvasElement | null {
  if (inks.has(p)) return inks.get(p)!;
  const bytes = decodePicture(p);
  let out: HTMLCanvasElement | null = null;
  if (bytes) {
    const c = document.createElement("canvas");
    c.width = p.width;
    c.height = p.height;
    const g = c.getContext("2d")!;
    const img = g.createImageData(p.width, p.height);
    const row = Math.ceil(p.width / 8);
    let inked = 0;
    for (let y = 0; y < p.height; y++)
      for (let x = 0; x < p.width; x++) {
        const black = (bytes[y * row + (x >> 3)]! >> (7 - (x & 7))) & 1;
        inked += black;
        const v = black ? 24 : 255; // printer ink is never quite black
        const o = (y * p.width + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
        img.data[o + 3] = 255;
      }
    // a picture that is nearly all paper prints as nothing: the plain label is used instead
    if (inked >= p.width * p.height * 0.12) {
      g.putImageData(img, 0, 0);
      const big = document.createElement("canvas");
      const up = p.width > 512 ? 1 : 3; // finer pictures need no enlarging
      big.width = p.width * up;
      big.height = p.height * up;
      const bg = big.getContext("2d")!;
      bg.imageSmoothingEnabled = false;
      bg.drawImage(c, 0, 0, big.width, big.height);
      out = big;
    }
  }
  inks.set(p, out);
  return out;
}

// ---------- drawing ----------
type G = CanvasRenderingContext2D;
const FONT = { hand: '"Permanent Marker", cursive', print: '"Pixelify Sans", "Atkinson Hyperlegible", sans-serif', ui: '"Atkinson Hyperlegible", system-ui, sans-serif' };

function ring(g: G) {
  g.beginPath();
  g.arc(500, 500, 470, 0, Math.PI * 2);
  g.arc(500, 500, 190, 0, Math.PI * 2, true);
  g.clip();
}

function circle(g: G, r: number, width: number, color: string, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(500, 500, r, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/** Text set along a circle of radius r: along the bottom (reading left to right, tops toward the hub) or the top. */
function arcText(g: G, text: string, r: number, where: "bottom" | "top", size: number, spacing: number, color: string, alpha = 1) {
  g.save();
  g.font = `700 ${size}px ${FONT.ui}`;
  g.fillStyle = color;
  g.globalAlpha = alpha;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const chars = [...text];
  const widths = chars.map((c) => g.measureText(c).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  let s = -total / 2;
  chars.forEach((c, i) => {
    const mid = s + (widths[i]! - spacing) / 2;
    // bottom: the angle runs from the left (pi) down through the bottom; top: from the left up through the top
    const phi = where === "bottom" ? Math.PI / 2 - mid / r : -Math.PI / 2 + mid / r;
    g.save();
    g.translate(500 + r * Math.cos(phi), 500 + r * Math.sin(phi));
    g.rotate(where === "bottom" ? phi - Math.PI / 2 : phi + Math.PI / 2);
    g.fillText(c, 0, 0);
    g.restore();
    s += widths[i]!;
  });
  g.restore();
}

/** Marker handwriting: a little tilted, a little uneven from line to line, the way people write on discs. */
function hand(g: G, lines: string[], size: number, y: number, color: string) {
  g.save();
  g.translate(500, y);
  g.rotate((-5 * Math.PI) / 180);
  g.translate(-500, -y);
  g.font = `${size}px ${FONT.hand}`;
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  lines.forEach((l, i) => {
    const ly = y + i * size * 1.02;
    g.save();
    if (i) (g.translate(500, ly), g.rotate((2 * Math.PI) / 180), g.translate(-500, -ly));
    g.fillText(l, 500 + (i ? 18 : 0), ly);
    g.restore();
  });
  g.restore();
}

function note(g: G, text: string, y: number, size: number, color: string, alpha: number) {
  g.save();
  g.translate(500, y);
  g.rotate((-3 * Math.PI) / 180);
  g.font = `${size}px ${FONT.hand}`;
  g.fillStyle = color;
  g.globalAlpha = alpha;
  g.textAlign = "center";
  g.fillText(text, 0, 0);
  g.restore();
}

function splitName(name: string): string[] {
  if (name.length <= 14) return [name];
  const mid = name.length / 2;
  let best = -1;
  for (let i = 0; i < name.length; i++) if (name[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best > 0 ? [name.slice(0, best), name.slice(best + 1)] : [name];
}

async function render(p: Props, pic: Picture | undefined): Promise<string | null> {
  const { kind, name, tint = "#f6c453" } = p;
  const base = kind === "blank" ? "blue" : kind === "marker" ? (p.photo ?? "silver") : "white";
  const [img] = await Promise.all([photo(DISC_PHOTOS[base].file), fonts()]);
  if (!img) return null;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d");
  if (!g) return null;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, N, N);
  g.scale(K, K);
  const printed = pic ? ink(pic) : null;
  const lines = splitName(name);
  const inkColor = DARK.has(tint) ? "#f7f1e3" : "#1e1914";

  if (kind === "pressed") {
    g.save();
    ring(g);
    g.globalCompositeOperation = "multiply";
    if (printed) {
      g.imageSmoothingEnabled = true;
      g.drawImage(printed, -250, 0, 1500, 1002);
    } else {
      // no picture: a fine pattern of dots, and the name big in the printed type
      g.fillStyle = "#1e191480";
      for (let y = 0; y < 1000; y += 22) for (let x = 0; x < 1000; x += 22) (g.beginPath(), g.arc(x + 5, y + 5, 3.2, 0, 7), g.arc(x + 16, y + 16, 3.2, 0, 7), g.fill());
      g.restore();
      g.save();
      g.globalCompositeOperation = "multiply";
      g.fillStyle = "#1e1914";
      g.textAlign = "center";
      lines.forEach((l, i) => {
        g.font = `${Math.min(96, 1100 / Math.max(6, l.length))}px ${FONT.print}`;
        g.fillText(l, 500, (lines.length > 1 ? 255 : 300) + i * 92);
      });
    }
    g.restore();
    g.save();
    g.globalCompositeOperation = "multiply";
    circle(g, 428, 84, tint);
    g.restore();
    circle(g, 385, 3, "#1e1914", 0.85);
    circle(g, 469, 3, "#1e1914", 0.85);
    circle(g, 192, 5, "#1e1914", 0.8);
    arcText(g, name.toUpperCase(), 428, "bottom", Math.max(36, Math.min(54, 1150 / Math.max(6, name.length))), 3, inkColor);
    if (p.note) arcText(g, p.note.toUpperCase(), 428, "top", 30, 6, inkColor, 0.92);
  } else if (kind === "burned") {
    if (printed) {
      g.save();
      ring(g);
      g.beginPath();
      g.rect(0, 0, 1000, 505);
      g.clip();
      g.globalCompositeOperation = "multiply";
      g.drawImage(printed, -120, 20, 1240, 828);
      g.restore();
    }
    g.save();
    g.globalAlpha = 0.7;
    g.strokeStyle = "#1e1914";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(92, 505);
    g.lineTo(908, 505);
    g.stroke();
    g.restore();
    hand(g, lines, Math.min(80, Math.max(54, Math.min(96, 900 / Math.max(5, name.length)))), lines.length > 1 ? 700 : 735, "#211a3d");
    if (p.note) note(g, p.note, 880, 36, "#211a3d", 0.75);
  } else if (kind === "marker") {
    hand(g, lines, Math.max(54, Math.min(96, 900 / Math.max(5, name.length))), lines.length > 1 ? 255 : 300, "#1d1838");
    if (p.note) note(g, p.note, 800, 40, "#1d1838", 0.7);
  } else {
    hand(g, ["make your", "own"], 84, 250, "#e9eef3");
    note(g, p.note ?? "blank disc", 810, 40, "#e9eef3", 0.8);
  }

  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/webp", 0.92));
  return blob ? URL.createObjectURL(blob) : c.toDataURL("image/png");
}

const labels = new Map<string, Promise<string | null>>();
/** Labels already drawn, so a desk that comes back shows them on its very first frame instead of bare discs. */
const drawn = new Map<string, string>();
const labelKey = (p: Props, pic: Picture | undefined) => [p.kind, p.name, p.note ?? "", p.tint ?? "", p.photo ?? "", pic ? `${pic.data.length}:${pic.data.slice(0, 48)}:${pic.data.slice(-48)}` : ""].join("|");
/** The finished label for these props, drawn once and shared by every disc that looks the same. */
function labelUrl(p: Props, pic: Picture | undefined): Promise<string | null> {
  const key = labelKey(p, pic);
  let u = labels.get(key);
  if (!u) {
    u = render(p, pic).then((x) => (x && drawn.set(key, x), x)).catch(() => null);
    labels.set(key, u);
  }
  return u;
}

export const DiscLabel = memo(function DiscLabel(props: Props) {
  const pic = stackPicture(props.stack);
  const base = props.kind === "blank" ? "blue" : props.kind === "marker" ? (props.photo ?? "silver") : "white";
  const [url, setUrl] = useState<string | null>(() => drawn.get(labelKey(props, pic)) ?? null);
  useEffect(() => {
    let live = true;
    void labelUrl(props, pic).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.kind, props.name, props.note, props.tint, props.photo, pic]);
  // until the label is drawn (a few milliseconds), the bare disc shows, so nothing pops in from empty
  return <img className="label" src={url ?? DISC_PHOTOS[base].file} alt="" draggable={false} decoding="async" />;
});
