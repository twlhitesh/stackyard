import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { Part, Rect } from "../model/types";
import { PartView, type DragMode } from "./PartView";
import { PictureCanvas } from "./PictureCanvas";
import type { Workspace } from "./store";

const FX_MS: Record<string, number> = { "very fast": 150, fast: 250, "": 450, slow: 800, "very slow": 1400 };

/** Whole-number scale on desktops (crisp pixels), fitted scale on small screens. */
function useScale(): [number, React.RefObject<HTMLDivElement | null>] {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const calc = () => {
      // the desk's padding leaves room for the status capsule above the card
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const fit = Math.min(w / 516, h / 346);
      setScale(fit >= 1 ? Math.min(3, Math.floor(fit)) : Math.max(0.5, fit));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [scale, box];
}

export function CardView({ ws }: { ws: Workspace }) {
  const [scale, boxRef] = useScale();
  const stack = ws.stack!;
  const card = ws.card!;
  const bg = stack.backgrounds.find((b) => b.id === card.background)!;
  const [drag, setDrag] = useState<{ id: number; rect: Rect } | null>(null);
  const dragRef = useRef<{ id: number; mode: DragMode; sx: number; sy: number; orig: Rect; rect: Rect } | null>(null);
  const author = ws.mode === "author";

  // keyboard: arrows go between cards in Browse mode when nothing is being typed
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      if (ws.dialog || ws.mode !== "browse") return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const handled = await ws.runner!.run("keyDown", { type: "card", id: ws.cardId }, [e.key]).catch(() => false);
        if (!handled) await ws.goRelative(e.key === "ArrowRight" ? "next" : "prev");
      } else if (e.key.length === 1) {
        void ws.send("keyDown", { type: "card", id: ws.cardId }, [e.key]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ws]);

  // announce the card for screen readers
  const cardNumber = stack.cards.findIndex((c) => c.id === card.id) + 1;
  const announce = `${card.name || "Card"}, card ${cardNumber} of ${stack.cards.length}`;

  const onAuthorDown = (e: RPointerEvent, part: Part, mode: DragMode) => {
    e.stopPropagation();
    ws.selection = part.id;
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
    d.rect = r;
    setDrag({ id: d.id, rect: r });
  };
  const onUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && (d.rect.x !== d.orig.x || d.rect.y !== d.orig.y || d.rect.w !== d.orig.w || d.rect.h !== d.orig.h)) ws.updatePart(d.id, { rect: d.rect });
    setDrag(null);
  };

  const onCardDown = (e: RPointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-part]")) return;
    if (author) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = Math.round((e.clientX - r.left) / scale);
      const y = Math.round((e.clientY - r.top) / scale);
      if (ws.tool !== "select") ws.addPart(ws.tool, Math.max(0, x - 2), Math.max(0, y - 2));
      else (ws.selection = null), ws.emit();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.altKey) {
      ws.panels.script = { ref: { type: "card", id: card.id } };
      ws.emit();
      return;
    }
    void ws.send("mouseDown", { type: "card", id: card.id });
  };

  const layers: { parts: Part[]; layer: "card" | "background"; owner: number }[] = ws.bgEditing ? [{ parts: bg.parts, layer: "background", owner: bg.id }] : [{ parts: bg.parts, layer: "background", owner: bg.id }, { parts: card.parts, layer: "card", owner: card.id }];
  const picture = ws.bgEditing ? bg.picture : null;
  const fxMs = ws.fx ? FX_MS[ws.fx.speed] ?? 450 : 0;

  return (
    <div className="desktop" ref={boxRef} style={{ ["--s" as string]: scale }}>
      <div className="card-wrap" style={{ width: 516 * scale, height: 346 * scale }}>
        <div className="sr-only" role="status" aria-live="polite">{announce}</div>
        <div
          key={ws.fx?.key ?? "still"}
          className={`card-frame ${author ? "author" : ""} ${ws.showScripts ? "show-scripts" : ""}`}
          data-fx={ws.fx?.effect}
          style={{ ["--fx-ms" as string]: `${fxMs}ms` }}
          onPointerDown={onCardDown}
          onPointerUp={() => !author && void ws.send("mouseUp", { type: "card", id: card.id })}
          onPointerMove={onMove}
          onPointerCancel={onUp}
          onPointerUpCapture={onUp}
          aria-label={announce}
        >
          <div className="card-content">
            {bg.picture && <PictureCanvas picture={bg.picture} />}
            {!ws.bgEditing && card.picture && <PictureCanvas picture={card.picture} />}
            {picture === null && null}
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
  );
}
