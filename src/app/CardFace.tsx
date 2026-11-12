// A read-only drawing of a card: background picture and parts, then the card's own picture and parts.
// Used for thumbnails, the home page demo and the old card underneath a visual effect.
// It uses the same class names as the live card, so both look exactly alike.

import { memo, type CSSProperties } from "react";
import { CARD_ICONS, iconRuns } from "../model/icons";
import type { Button, Card, Part, Stack } from "../model/types";
import { DeviceScale, PictureCanvas } from "./PictureCanvas";

export function textStyle(p: Part): CSSProperties {
  const s = p.textStyle;
  return { fontSize: p.textSize, fontWeight: s.includes("bold") ? 700 : 400, fontStyle: s.includes("italic") ? "italic" : "normal", textDecoration: s.includes("underline") ? "underline" : "none" };
}

/** A button's icon, drawn as crisp black and white squares at the largest whole size that fits. */
export function CardIcon({ name, maxW, maxH }: { name: string; maxW: number; maxH: number }) {
  const art = CARD_ICONS[name];
  if (!art) return null;
  const k = Math.max(1, Math.floor(Math.min(maxW / art.w, maxH / art.h)));
  return (
    <svg className="card-icon" width={art.w * k} height={art.h * k} viewBox={`0 0 ${art.w} ${art.h}`} shapeRendering="crispEdges" aria-hidden="true">
      {iconRuns(art).map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.black ? "#000" : "#fff"} />)}
    </svg>
  );
}

/** What goes inside a button: its icon (if any) and its name (if shown). */
export function ButtonFace({ b, h }: { b: Button; h: number }) {
  const label = b.showName ? b.name : "";
  if (!b.icon) return <>{label}</>;
  const room = label ? h - b.textSize - 6 : h - 4;
  return (
    <span className="btn-face">
      <CardIcon name={b.icon} maxW={b.rect.w - 4} maxH={room} />
      {label && <span>{label}</span>}
    </span>
  );
}

export function fieldTextOf(stack: Stack, card: Card, p: Part, layer: "card" | "background"): string {
  if (p.kind !== "field") return "";
  void stack;
  return layer === "card" || p.sharedText ? p.text : (card.fieldText[String(p.id)] ?? "");
}

function StaticPart({ stack, card, p, layer }: { stack: Stack; card: Card; p: Part; layer: "card" | "background" }) {
  if (!p.visible) return null;
  const style: CSSProperties = { left: p.rect.x, top: p.rect.y, width: p.rect.w, height: p.rect.h, ...textStyle(p) };
  if (p.kind === "graphic") return <div className={`part gfx ${p.shape}`} style={style} />;
  if (p.kind === "button") {
    return (
      <div className={`part btn ${p.style} ${p.hilite ? "hilite" : ""}`} style={style}>
        <ButtonFace b={p} h={p.rect.h} />
      </div>
    );
  }
  return <div className={`part fld ${p.style}`} style={style}>{fieldTextOf(stack, card, p, layer)}</div>;
}

/** The whole card as it looks right now, with nothing clickable. */
export function CardFaceContent({ stack, card }: { stack: Stack; card: Card }) {
  const bg = stack.backgrounds.find((b) => b.id === card.background);
  return (
    <div className="card-content" aria-hidden="true">
      {bg?.picture && <PictureCanvas picture={bg.picture} />}
      {card.picture && <PictureCanvas picture={card.picture} />}
      {bg?.parts.map((p) => <StaticPart key={p.id} stack={stack} card={card} p={p} layer="background" />)}
      {card.parts.map((p) => <StaticPart key={p.id} stack={stack} card={card} p={p} layer="card" />)}
    </div>
  );
}

/** A small framed picture of a card, for lists and the home page. Redraws only when the card changes. */
export const CardThumb = memo(
  function CardThumb({ stack, card, width }: { stack: Stack; card: Card; width: number; sig: string }) {
    const s = width / 512;
    return (
      <div className="card-thumb" style={{ width, height: Math.round(342 * s) }}>
        <div className="card-frame-thumb" style={{ transform: `scale(${s})` }}>
          <DeviceScale.Provider value={s * (window.devicePixelRatio || 1)}>
            <CardFaceContent stack={stack} card={card} />
          </DeviceScale.Provider>
        </div>
      </div>
    );
  },
  (a, b) => a.sig === b.sig && a.width === b.width,
);

/** A string that changes whenever what a card shows changes (cheap enough to compute on every render). */
export function cardSig(stack: Stack, card: Card): string {
  const bg = stack.backgrounds.find((b) => b.id === card.background);
  return JSON.stringify([card.id, card.parts, card.fieldText, bg?.parts, card.picture?.data.length, bg?.picture?.data.length]);
}
