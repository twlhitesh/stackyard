// Pip, Stackyard's guide: a little index card with a folded corner. All art is original pixel art,
// drawn from the text grids below (one letter per pixel) and rendered as crisp SVG squares.

import type { ReactElement } from "react";
import { PALETTE } from "./palette";

const KEYS: Record<string, string> = { k: PALETTE.ink, w: PALETTE.card, o: PALETTE.pumpkin, y: PALETTE.lantern, c: PALETTE.paperDeep, p: PALETTE.desk, m: PALETTE.moss, r: PALETTE.rose };

export type Mood = "happy" | "wave" | "think" | "oops" | "sleep";

const BODY_TOP = [
  "..kkkkkkkk....",
  "..kwwwwwwkk...",
  "..kwwwwwwkwk..",
  "..kwwwwwwkkkk.",
  "..kwwwwwwwwwk.",
];
const LEGS = ["..kwwwwwwwwwk.", "..kwwwwwwwwwk.", "..kkkkkkkkkkk.", "....k....k....", "...kk....kk..."];

// rows 5 to 9: eyes, arms, cheeks and mouth change with the mood
const FACES: Record<Mood, string[]> = {
  happy: ["..kwwkwwwkwwk.", "..kwwkwwwkwwk.", ".kkwwwwwwwwwkk", "..kwokwwwkowk.", "..kwwwkkkwwwk."],
  wave: ["..kwwkwwwkwwkk", "..kwwkwwwkwwkk", ".kkwwwwwwwwwk.", "..kwokwwwkowk.", "..kwwwkkkwwwk."],
  think: ["..kwkwwwwkwwk.", "..kwwwwwwwwwk.", ".kkwwwwwwwwwkk", "..kwowwwwwowk.", "..kwwwwkkkwwk."],
  oops: ["..kwkwkwkwkwk.", "..kwwkwwwkwwk.", ".kkwkwkwkwkwkk", "..kwowwwwwowk.", "..kwwwwkwwwwk."],
  sleep: ["..kwwwwwwwwwk.", "..kwkkwwwkkwk.", ".kkwwwwwwwwwkk", "..kwowwwwwowk.", "..kwwwwkwwwwk."],
};

export function pipRows(mood: Mood): string[] {
  return [...BODY_TOP, ...FACES[mood], ...LEGS];
}

/** Render a grid of letters as SVG squares. Unknown letters and "." are see-through. */
export function PixelArt({ rows, scale = 4, label, className }: { rows: string[]; scale?: number; label?: string; className?: string }) {
  const w = Math.max(...rows.map((r) => r.length));
  const rects: ReactElement[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      // merge runs of the same color into one rectangle
      const ch = row[x]!;
      const fill = KEYS[ch];
      if (!fill) continue;
      let run = 1;
      while (row[x + run] === ch) run++;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={run} height={1} fill={fill} />);
      x += run - 1;
    }
  });
  return (
    <svg className={className} viewBox={`0 0 ${w} ${rows.length}`} width={w * scale} height={rows.length * scale} shapeRendering="crispEdges" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {rects}
    </svg>
  );
}

export function Pip({ mood = "happy", scale = 4, label, className = "" }: { mood?: Mood; scale?: number; label?: string; className?: string }) {
  return <PixelArt rows={pipRows(mood)} scale={scale} label={label} className={`pip pip-${mood} ${className}`} />;
}

// small icons for the sample tiles and the capsule
export const ICONS: Record<string, string[]> = {
  house: ["....kk....", "...kyyk...", "..kyyyyk..", ".kkkkkkkk.", ".kwwwwwwk.", ".kwkwwkwk.", ".kwwwwwwk.", ".kwwkkwwk.", ".kwwkkwwk.", ".kkkkkkkk."],
  planet: ["...kkkk...", "..kyyyyk..", ".kyyyyyykk", "kkkkkkkkok", "kyyyyyykok", ".kyyyyyyk.", "kokkkkkkk.", "..kyyyyk..", "...kkkk...", ".........."],
  pot: ["..k.k.k...", "...k.k....", ".kkkkkkkk.", "kkwwwwwwkk", ".kwwwwwwk.", ".kooooook.", ".kooooook.", ".kwwwwwwk.", "..kkkkkk..", ".........."],
  talk: ["..........", ".kkkkkkk..", "kyyyyyyyk.", "kyyyyyyyk.", "kykykykyk.", "kyyyyyyyk.", "kyyyyyyyk.", ".kkyykkk..", "..kyk.....", "..kk......"],
  wrench: ["......kk..", ".....kyyk.", "....kyyk..", "...kyyk...", "..kyyk....", ".kook.....", "kook......", "kok.......", ".k........", ".........."],
  note: ["....kkkk..", "....kyyk..", "....k..k..", "....k..k..", "....k..k..", "..kkk.kkk.", ".kyyk.kyyk", ".kkk..kkk.", "..........", ".........."],
  moon: ["...kkk....", "..kyyk....", ".kyyk.....", ".kyyk.....", ".kyyk.....", ".kyyyk....", "..kyyykkk.", "...kyyyyk.", "....kkkk..", ".........."],
  check: ["..........", "........kk", ".......kmk", "......kmk.", "kk...kmk..", "kmk.kmk...", ".kmkmk....", "..kmk.....", "...k......", ".........."],
  box: ["..........", ".kkkkkkkk.", "kyyyyyyyyk", "kkkkkkkkkk", "kwwwwwwwwk", "kwwkkkkwwk", "kwwwwwwwwk", "kwwwwwwwwk", ".kkkkkkkk.", ".........."],
  book: ["..........", ".kkkkkkk..", "kwwkwwwwk.", "kwkkkkkwk.", "kwwwwwwwk.", "kwkkkkwwk.", "kwwwwwwwk.", "kooooooook", ".kkkkkkkk.", ".........."],
  star: ["....kk....", "....kk....", "...kyyk...", "..kyyyyk..", "kkyyyyyykk", "kkyyyyyykk", "..kyyyyk..", "...kyyk...", "....kk....", "....kk...."],
  bang: ["...kkk....", "..krrrk...", "..krrrk...", "..krrrk...", "...krk....", "...krk....", "....k.....", "...kkk....", "...krk....", "...kkk...."],
};

export function Icon({ name, scale = 2, label }: { name: keyof typeof ICONS; scale?: number; label?: string }) {
  return <PixelArt rows={ICONS[name]!} scale={scale} label={label} className="icon" />;
}
