// The notch: one black pill fixed to the exact centre of the window, hanging from the top edge.
//
// Built to stay sharp. It is plain DOM: a div with a border-radius, no SVG filter, no clip-path, no scaling and no blur,
// because each of those makes the browser draw the pill (and the words in it) into a bitmap and stretch it, which is what
// made the old one look soft and pixelated while it moved. Everything that moves is its width, its height and its radius.
//
//  - Width and height are springs that keep their velocity when retargeted, so a change that arrives mid-morph bends the
//    motion instead of restarting it. At rest both are whole pixels, so the edges and the words land on the pixel grid.
//  - The compact and expanded content are two layers cross-faded by how far open the pill is (opacity only).
//  - A second activity shows as a separate small pill that slides out from behind the notch.
//  - Drag it: it tracks the pointer 1:1, resists past its limits (rubber band), and on release projects where the
//    momentum was heading and settles there with the release velocity. Holding it also opens it.
//  - It never takes part in the bar's layout: `position: fixed` at the middle of the window.

import { animate, m, useMotionValue, useTransform } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";

export type Tone = "calm" | "busy" | "good" | "bad" | "ai";

export interface Satellite {
  key: string;
  /** width of the bubble in px */
  w: number;
  tone?: Tone;
  children: ReactNode;
}

interface Props {
  kind: string;
  tone?: Tone;
  /** changes whenever the compact content is a different thing, so the notch re-measures and cross-fades */
  contentKey: string;
  live?: string;
  /** the compact content */
  children: ReactNode;
  /** what it holds when open; without it the notch cannot be opened by dragging */
  expanded?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  satellite?: Satellite | null;
  overlay?: ReactNode;
  rootRef?: Ref<HTMLDivElement>;
}

const BAR_H = 32; // the resting pill is 32px tall, like the hardware cut-out it imitates
const MAX_RADIUS = 32;
const SPRING = { type: "spring", stiffness: 380, damping: 27, mass: 1 } as const;
const LONG_PRESS_MS = 380;
const DRAG_START = 6;

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Apple's resistance curve: the further past the limit, the less the shape follows. */
function rubberband(over: number, dimension: number, constant = 0.55): number {
  return (over * dimension * constant) / (dimension + constant * Math.abs(over));
}
/** Where a flick would come to rest: exponential decay, the way scroll deceleration is modelled. */
function project(velocityPxPerSec: number, rate = 0.998): number {
  return ((velocityPxPerSec / 1000) * rate) / (1 - rate);
}

/** A layer's natural size, rounded up to whole pixels so nothing is ever cut off at the edge. */
const sizeOf = (el: HTMLElement): { w: number; h: number } => {
  const r = el.getBoundingClientRect();
  return { w: Math.ceil(r.width), h: Math.max(BAR_H, Math.ceil(r.height)) };
};

export function Notch({ kind, tone = "calm", contentKey, live = "", children, expanded, open = false, onOpenChange, satellite, overlay, rootRef }: Props) {
  const compactRef = useRef<HTMLDivElement>(null);
  const expandedRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // size of the pill, and the natural sizes of the two layers
  const W = useMotionValue(220);
  const H = useMotionValue(BAR_H);
  const cW = useMotionValue(220), cH = useMotionValue(BAR_H);
  const eW = useMotionValue(220), eH = useMotionValue(BAR_H);
  const SW = useMotionValue(0); // the bubble's width
  const SP = useMotionValue(0); // 0 = tucked behind the notch, 1 = out
  const [pressed, setPressed] = useState(false);
  const [lastSat, setLastSat] = useState<Satellite | null>(null);
  const dragging = useRef(false);

  const isOpen = open && !!expanded;

  // ---- measure the layers ----
  useLayoutEffect(() => {
    const read = () => {
      const c = compactRef.current, e = expandedRef.current;
      if (c) {
        const s = sizeOf(c);
        cW.set(s.w);
        cH.set(s.h);
      }
      if (e) {
        const s = sizeOf(e);
        eW.set(s.w);
        eH.set(s.h);
      }
      retarget();
    };
    read();
    const ro = new ResizeObserver(read);
    if (compactRef.current) ro.observe(compactRef.current);
    if (expandedRef.current) ro.observe(expandedRef.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentKey, !!expanded, isOpen]);

  // ---- go to the right size, carrying whatever velocity the pill already has ----
  const retarget = useCallback(() => {
    if (dragging.current) return;
    const tw = isOpen ? eW.get() : cW.get();
    const th = isOpen ? eH.get() : cH.get();
    if (reducedMotion()) (W.jump(tw), H.jump(th));
    else (animate(W, tw, SPRING), animate(H, th, SPRING));
  }, [isOpen, W, H, cW, cH, eW, eH]);
  useEffect(() => retarget(), [retarget]);

  // ---- the second pill: slides out from behind the notch, and back in ----
  useEffect(() => {
    if (satellite) {
      setLastSat(satellite);
      SW.set(satellite.w);
      if (reducedMotion()) SP.jump(1);
      else void animate(SP, 1, { type: "spring", stiffness: 300, damping: 26, mass: 1 });
    } else if (reducedMotion()) {
      SP.jump(0);
      setLastSat(null);
    } else {
      void animate(SP, 0, { type: "spring", stiffness: 340, damping: 32, mass: 1 }).then(() => setLastSat(null));
    }
  }, [satellite, SP, SW]);

  // ---- derived values ----
  const range = () => Math.max(1, eH.get() - cH.get());
  const progress = useTransform([H, cH, eH], ([h, ch, eh]: number[]) => clamp((h - ch) / Math.max(1, eh - ch), 0, 1));
  const compactOpacity = useTransform(progress, [0, 0.45], [1, 0]);
  const expandedOpacity = useTransform(progress, [0.35, 1], [0, 1]);
  const expandedEvents = useTransform(progress, (p) => (p > 0.5 ? "auto" : "none"));
  const radius = useTransform([W, H], ([w, h]: number[]) => Math.min(h / 2, w / 2, MAX_RADIUS));
  // centred with a margin, not a transform: a fractional transform would put the words between pixels
  const left = useTransform(W, (w) => -Math.round(w / 2));
  const shadow = useTransform(progress, (p) => `0 ${(14 * p).toFixed(1)}px ${(30 * p).toFixed(1)}px rgb(0 0 0 / ${(0.3 * p).toFixed(3)})`);
  const satLeft = useTransform([W, SP, SW], ([w, p, sw]: number[]) => Math.round(w / 2 + lerp(-sw - 4, 8, p)));
  const satOpacity = useTransform(SP, [0, 0.3, 1], [0, 1, 1]);
  const satScale = useTransform(SP, [0, 1], [0.7, 1]);

  // ---- gestures: 1:1 tracking, rubber band, momentum projection ----
  const press = useRef<{ id: number; y0: number; moved: boolean; timer: number; startH: number; samples: { t: number; y: number }[]; suppress: boolean } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !onOpenChange || !expanded) return;
    const interactive = (e.target as HTMLElement).closest("input, textarea, select, a, .deck-dots button");
    if (interactive) return;
    // pointer capture waits until it is clearly a drag, so a plain click still reaches the button underneath
    const p = { id: e.pointerId, y0: e.clientY, moved: false, startH: H.get(), samples: [{ t: performance.now(), y: e.clientY }], suppress: false, timer: 0 };
    setPressed(true);
    // holding opens it, the way a long press expands a live activity
    if (!isOpen) {
      p.timer = window.setTimeout(() => {
        if (!press.current || press.current.moved) return;
        press.current.suppress = true;
        navigator.vibrate?.(8);
        onOpenChange(true);
      }, LONG_PRESS_MS);
    }
    press.current = p;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    const dy = e.clientY - p.y0;
    if (!p.moved && Math.abs(dy) > DRAG_START) {
      p.moved = true;
      clearTimeout(p.timer);
      bodyRef.current?.setPointerCapture(p.id);
      dragging.current = true;
      H.stop();
      W.stop();
    }
    if (!p.moved) return;
    const now = performance.now();
    p.samples.push({ t: now, y: e.clientY });
    while (p.samples.length > 2 && now - p.samples[0]!.t > 90) p.samples.shift();
    const minH = cH.get(), maxH = eH.get();
    let h = p.startH + dy;
    if (h > maxH) h = maxH + rubberband(h - maxH, 120);
    else if (h < minH) h = minH - rubberband(minH - h, 40) * 0.5;
    h = Math.max(BAR_H - 6, h);
    const t = clamp((h - minH) / range(), 0, 1);
    H.set(h);
    W.set(lerp(cW.get(), eW.get(), t));
    p.suppress = true;
  };

  const finish = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    clearTimeout(p.timer);
    setPressed(false);
    if (p.moved) bodyRef.current?.releasePointerCapture(e.pointerId);
    if (p.moved) {
      const first = p.samples[0]!, lastS = p.samples[p.samples.length - 1]!;
      const dt = Math.max(16, lastS.t - first.t);
      const v = ((lastS.y - first.y) / dt) * 1000; // px per second, down is positive
      const projected = H.get() + project(v);
      const mid = cH.get() + range() / 2;
      const nextOpen = projected > mid;
      dragging.current = false;
      const tw = nextOpen ? eW.get() : cW.get(), th = nextOpen ? eH.get() : cH.get();
      // hand the release velocity to the spring so there is no seam between the finger and the animation
      if (reducedMotion()) (W.jump(tw), H.jump(th));
      else (void animate(H, th, { ...SPRING, velocity: v }), void animate(W, tw, SPRING));
      if (nextOpen !== isOpen) onOpenChange?.(nextOpen);
      else retarget();
    }
    // a drag or a long press is not a click
    if (p.suppress) {
      const stop = (ev: Event) => (ev.stopPropagation(), ev.preventDefault());
      window.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", stop, true), 60);
    }
    press.current = null;
  };

  const sat = satellite ?? lastSat;
  return (
    <div ref={rootRef} className="capsule" data-kind={kind} data-tone={tone} data-open={isOpen || undefined}>
      <span className="sr-only" role="status" aria-live="polite">{live}</span>

      {sat && (
        <m.div className="notch-sat" data-tone={sat.tone ?? "calm"} style={{ width: sat.w, height: BAR_H, marginLeft: satLeft, opacity: satOpacity, scale: satScale, transformOrigin: "0% 50%" }}>
          <div className="notch-sat-inner">{sat.children}</div>
        </m.div>
      )}

      <m.div
        ref={bodyRef}
        className="notch-body"
        data-pressed={pressed || undefined}
        style={{ width: W, height: H, marginLeft: left, borderRadius: radius, boxShadow: shadow, touchAction: expanded ? "none" : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        <m.div className="notch-layer" style={{ opacity: compactOpacity }}>
          <div ref={compactRef} className="capsule-content" key={contentKey}>
            {children}
          </div>
        </m.div>
        {expanded && (
          <m.div className="notch-layer expanded" style={{ opacity: expandedOpacity, pointerEvents: expandedEvents }} inert={!isOpen}>
            <div ref={expandedRef} className="capsule-content">{expanded}</div>
          </m.div>
        )}
      </m.div>
      {overlay}
    </div>
  );
}
