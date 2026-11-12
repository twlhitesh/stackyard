import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode, type Ref } from "react";
import type { Part, Rect } from "../model/types";
import { CardFaceContent } from "./CardFace";
import { PartView, type DragMode } from "./PartView";
import { DeviceScale, PictureCanvas } from "./PictureCanvas";
import type { Workspace } from "./store";

const FX_MS: Record<string, number> = { "very fast": 160, fast: 280, "": 420, slow: 720, "very slow": 1200 };
// the card (its border is inside these numbers), and the bezel drawn around it
const CARD = { w: 512, h: 342, bezel: 10 };

/**
 * The largest size at which every card pixel covers a whole number of screen pixels, so pictures and
 * dither patterns stay crisp: 1x, 2x, 3x on ordinary screens, and also 1.5x or 2.5x on high-density ones.
 * When that would leave a lot of the stage empty, the card fills the space instead and its pictures are
 * smoothed (soft), the way a modern screen shows an old one. Screens too small for 1x get a fitted size.
 */
export function crispScale(w: number, h: number, dpr: number): { scale: number; soft: boolean } {
  const fit = Math.min((w - CARD.bezel * 2) / CARD.w, (h - CARD.bezel * 2) / CARD.h, 3);
  if (fit < 1) return { scale: Math.max(0.4, fit), soft: true };
  const crisp = Math.max(1, Math.floor(fit * dpr + 1e-6) / dpr);
  return crisp >= fit * 0.85 ? { scale: crisp, soft: false } : { scale: Math.floor(fit * 20) / 20, soft: true };
}

function useScale(): [{ scale: number; soft: boolean }, React.RefObject<HTMLDivElement | null>] {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState({ scale: 1, soft: false });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const calc = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      setScale(crispScale(w, h, window.devicePixelRatio || 1));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    window.addEventListener("resize", calc);
    return () => (ro.disconnect(), window.removeEventListener("resize", calc));
  }, []);
  return [scale, box];
}

export function CardView({ ws, className = "desktop", titlebar, wrapRef, wrapStyle }: { ws: Workspace; className?: string; titlebar?: ReactNode; wrapRef?: Ref<HTMLDivElement>; wrapStyle?: CSSProperties }) {
  const [{ scale, soft }, boxRef] = useScale();
  const stack = ws.stack!;
  const card = ws.card!;
  const bg = stack.backgrounds.find((b) => b.id === card.background)!;
  const [drag, setDrag] = useState<{ id: number; rect: Rect } | null>(null);
  const dragRef = useRef<{ id: number; mode: DragMode; sx: number; sy: number; orig: Rect; rect: Rect } | null>(null);
  const author = ws.mode === "author";
  // the card being left stays underneath until the visual effect has finished
  const [under, setUnder] = useState<{ key: number; from: number } | null>(null);
  const fx = ws.fx;
  useEffect(() => {
    if (fx) setUnder({ key: fx.key, from: fx.from });
  }, [fx?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // arrow keys go between cards (with the same transition as the Next and Back controls)
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      if (ws.dialog || ws.mode !== "browse") return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const arrow = ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as Record<string, string>)[e.key];
      if (arrow) {
        // HyperCard's arrowKey message: a script can steer something with the arrows; if none handles it, left and right turn the page
        if (arrow === "left" || arrow === "right" || ws.runner!.handlesOnCard("arrowKey")) e.preventDefault();
        const handled = await ws.runner!.run("arrowKey", { type: "card", id: ws.cardId }, [arrow]).catch(() => false);
        if (!handled && (arrow === "left" || arrow === "right")) await ws.goRelative(arrow === "right" ? "next" : "prev");
      } else if (e.key.length === 1) {
        void ws.send("keyDown", { type: "card", id: ws.cardId }, [e.key]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ws]);

  // HyperCard's idle message, sent to the card about ten times a second while nothing else runs. Only when a script on
  // the card's path has `on idle`, only in browse mode, and never while the tab is hidden, so an idle page costs nothing.
  useEffect(() => {
    if (author) return;
    const t = window.setInterval(() => !document.hidden && void ws.idle(), 100);
    return () => window.clearInterval(t);
  }, [ws, author]);

  const cardNumber = stack.cards.findIndex((c) => c.id === card.id) + 1;
  const announce = `${card.name || "Card"}, card ${cardNumber} of ${stack.cards.length}`;

  const onAuthorDown = (e: RPointerEvent, part: Part, mode: DragMode) => {
    e.stopPropagation();
    if (ws.selection !== part.id) ws.select(part.id);
    dragRef.current = { id: part.id, mode, sx: e.clientX, sy: e.clientY, orig: { ...part.rect }, rect: { ...part.rect } };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    ws.emit();
  };
  const onMove = (e: RPointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = Math.round((e.clientX - d.sx) / scale);
    const dy = Math.round((e.clientY - d.sy) / scale);
    const r = { ...d.orig };
    if (d.mode === "move") (r.x += dx), (r.y += dy);
    if (d.mode === "se" || d.mode === "e") r.w = Math.max(8, d.orig.w + dx);
    if (d.mode === "se" || d.mode === "s") r.h = Math.max(8, d.orig.h + dy);
    // a part stays on the card: it can't be dragged or stretched past the 512 x 342 edge and lost
    if (d.mode === "move") {
      r.x = Math.max(0, Math.min(512 - r.w, r.x));
      r.y = Math.max(0, Math.min(342 - r.h, r.y));
    } else {
      r.w = Math.max(8, Math.min(512 - r.x, r.w));
      r.h = Math.max(8, Math.min(342 - r.y, r.h));
    }
    d.rect = r;
    setDrag({ id: d.id, rect: r });
  };
  const onUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && (d.rect.x !== d.orig.x || d.rect.y !== d.orig.y || d.rect.w !== d.orig.w || d.rect.h !== d.orig.h)) ws.updatePart(d.id, { rect: d.rect });
    setDrag(null);
  };

  // the mouseLoc and clickLoc functions read this: the pointer in card pixels, kept before any part handles the event
  const track = (e: RPointerEvent, what: "down" | "move" | "up") => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const at = { x: Math.max(0, Math.min(CARD.w, (e.clientX - r.left) / scale)), y: Math.max(0, Math.min(CARD.h, (e.clientY - r.top) / scale)) };
    ws.pointer.mouse = at;
    if (what === "down") (ws.pointer.click = at), (ws.pointer.down = true);
    if (what === "up") ws.pointer.down = false;
  };

  const onCardDown = (e: RPointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-part]")) return;
    if (author) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = Math.round((e.clientX - r.left) / scale);
      const y = Math.round((e.clientY - r.top) / scale);
      if (ws.tool !== "select") ws.addPart(ws.tool, Math.max(0, x - 2), Math.max(0, y - 2));
      else ws.select(null);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey) {
      ws.panels.script = { ref: { type: "card", id: card.id } };
      ws.emit();
      return;
    }
    ws.lensOn({ type: "card", id: card.id });
    void ws.send("mouseDown", { type: "card", id: card.id });
  };

  const layers: { parts: Part[]; layer: "card" | "background"; owner: number }[] = ws.bgEditing ? [{ parts: bg.parts, layer: "background", owner: bg.id }] : [{ parts: bg.parts, layer: "background", owner: bg.id }, { parts: card.parts, layer: "card", owner: card.id }];
  const fromCard = under && fx && under.key === fx.key ? stack.cards.find((c) => c.id === under.from) : undefined;
  const fxMs = fx ? (FX_MS[fx.speed] ?? 420) : 0;

  return (
    <DeviceScale.Provider value={scale * (window.devicePixelRatio || 1)}>
    <div className={className} ref={boxRef} style={{ ["--s" as string]: scale }}>
      <div className="card-wrap" ref={wrapRef} style={{ width: CARD.w * scale, height: CARD.h * scale, ...wrapStyle }}>
        {titlebar && <div className="card-titlebar">{titlebar}</div>}
        <div className="sr-only" role="status" aria-live="polite">{announce}</div>
        <div
          className={`card-frame ${author ? "author" : ""} ${ws.showScripts ? "show-scripts" : ""} ${soft ? "soft" : ""}`}
          data-fx={fromCard ? fx!.effect : undefined}
          style={{ ["--fx-ms" as string]: `${fxMs}ms` }}
          onPointerDown={onCardDown}
          onPointerUp={() => !author && void ws.send("mouseUp", { type: "card", id: card.id })}
          onPointerMove={onMove}
          onPointerCancel={onUp}
          onPointerUpCapture={(e) => (track(e, "up"), onUp())}
          onPointerDownCapture={(e) => track(e, "down")}
          onPointerMoveCapture={(e) => track(e, "move")}
          onAnimationEnd={(e) => {
            if ((e.target as HTMLElement).classList.contains("card-content")) setUnder(null);
          }}
          aria-label={announce}
        >
          {fromCard && (
            <div className="card-under" key={`under-${fx!.key}`}>
              <CardFaceContent stack={stack} card={fromCard} />
            </div>
          )}
          <div className="card-content" key={`${card.id}-${fx?.key ?? 0}`}>
            {bg.picture && <PictureCanvas picture={bg.picture} />}
            {!ws.bgEditing && card.picture && <PictureCanvas picture={card.picture} />}
            {layers.map(({ parts, layer, owner }) =>
              parts.map((p) => {
                const d = drag?.id === p.id ? drag.rect : p.rect;
                const text = p.kind === "field" ? ws.runner!.fieldText(card, { part: p, layer, owner }) : "";
                return <PartView key={p.id} ws={ws} part={p} layer={layer} owner={owner} rect={d} text={text} selected={author && ws.selection === p.id} onAuthorDown={onAuthorDown} />;
              }),
            )}
          </div>
          {ws.bgEditing && <div className="layer-marker">Background</div>}
        </div>
      </div>
    </div>
    </DeviceScale.Provider>
  );
}
