// A row of tokens, one per way in. Each token is an eye whose pupil follows the pointer.
// The token under the pointer (or focus) is the "active" one; the page shows a preview of it.

import { memo, useEffect, useRef } from "react";
import { onPointer } from "./pointerHub";

export interface EyeCell {
  key: string;
  label: string;
  color: string;
  onClick: () => void;
}

const TRAVEL = 0.34; // of the iris radius
const FAR = 260; // px: the pupil reaches full travel at this distance

export const EyeStrip = memo(function EyeStrip({ cells, active, onActive, label = "Choose one" }: { cells: EyeCell[]; active: string; onActive: (key: string) => void; label?: string }) {
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pupils = [...el.querySelectorAll<SVGGElement>(".pupil-group")];
    const cur = pupils.map(() => ({ x: 0, y: 0 }));
    const goal = pupils.map(() => ({ x: 0, y: 0 }));
    let raf = 0, vis = true, dirty = true;
    // where each eye is, measured once and again only after the page has scrolled or resized (not on every move)
    const centres = pupils.map(() => ({ x: 0, y: 0, half: 0 }));
    const measure = () => {
      pupils.forEach((p, i) => {
        const r = p.ownerSVGElement!.getBoundingClientRect();
        centres[i] = { x: r.left + r.width / 2, y: r.top + r.height / 2, half: r.width / 2 };
      });
      dirty = false;
    };
    const scroller = el.closest<HTMLElement>(".home");
    const markDirty = () => (dirty = true);
    const frame = () => {
      raf = 0;
      let moving = false;
      pupils.forEach((p, i) => {
        const c = cur[i]!, g = goal[i]!;
        c.x += (g.x - c.x) * 0.2;
        c.y += (g.y - c.y) * 0.2;
        if (Math.abs(g.x - c.x) > 0.01 || Math.abs(g.y - c.y) > 0.01) moving = true;
        p.style.transform = `translate(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px)`;
      });
      if (moving && vis) raf = requestAnimationFrame(frame);
    };
    const onMove = (px: number, py: number) => {
      if (!vis) return;
      if (dirty) measure();
      pupils.forEach((_, i) => {
        const c = centres[i]!;
        const dx = px - c.x, dy = py - c.y;
        const dist = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, dist / FAR) * TRAVEL * c.half;
        goal[i] = { x: (dx / dist) * k, y: (dy / dist) * k };
      });
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver((es) => (vis = es.some((e) => e.isIntersecting)), { rootMargin: "100px" });
    io.observe(el);
    const off = onPointer(onMove);
    (scroller ?? window).addEventListener("scroll", markDirty, { passive: true });
    window.addEventListener("resize", markDirty);
    return () => {
      off();
      (scroller ?? window).removeEventListener("scroll", markDirty);
      window.removeEventListener("resize", markDirty);
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [cells.length]);

  return (
    <nav className="eye-strip" ref={strip} aria-label={label}>
      {cells.map((c, i) => (
        <button
          key={c.key}
          className={`eye-cell${i === cells.length - 1 ? " last" : ""}${c.key === active ? " on" : ""}`}
          onClick={c.onClick}
          onPointerEnter={() => onActive(c.key)}
          onFocus={() => onActive(c.key)}
        >
          <svg viewBox="0 0 100 100" className="eye" aria-hidden="true">
            <circle cx="50" cy="50" r="46" fill={c.color} />
            <g className="pupil-group">
              <circle cx="50" cy="50" r="22" fill="#1e1914" />
              <circle cx="58" cy="41" r="6" fill="#fbf6ec" className="twinkle" />
            </g>
          </svg>
          <span className="eye-label">{c.label}</span>
        </button>
      ))}
    </nav>
  );
});
