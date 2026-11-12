// A link or button whose underline is a drawn line ending in a dot. The line bulges toward the pointer when it
// is near and ripples as the page scrolls. Behaviour described in docs/research/peabodyhouse-engine-notes.md.

import { useEffect, useRef, type ButtonHTMLAttributes } from "react";
import { onPointer } from "./pointerHub";

const NEAR = 200; // px: the pointer counts inside this distance
const BUMP = 22; // px at full strength
const SIGMA = 18; // px
const CHASE = 0.12;
const SLEEP = 0.05;
const PIN = 72; // px at each end that eases flat

const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export function CtaLine({ children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const host = useRef<HTMLButtonElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);

  useEffect(() => {
    const el = host.current, ln = line.current, p = path.current, d = dot.current;
    if (!el || !ln || !p || !d) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, bump = 0, wave = 0, mx = -9999, my = -9999, bumpX = 0, vis = true;
    let lastY = 0, speed = 0, lastT = performance.now();
    const scroller = el.closest<HTMLElement>(".home");

    function render(r: DOMRect = ln!.getBoundingClientRect()) {
      const w = r.width, h = r.height;
      if (w < 8 || h === 0) return;
      const cy = h / 2, n = Math.max(12, Math.min(160, Math.round(w / 4) + 1));
      const xs: number[] = [], ys: number[] = [];
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * (w - 4);
        const edge = ease(Math.min(x, w - 4 - x) / Math.min(PIN, w / 2));
        const g = bump * Math.exp(-((x - bumpX) ** 2) / (2 * SIGMA * SIGMA));
        const standing = wave * Math.cos((Math.PI * (x / (w - 4) - 0.5)) * 2);
        xs.push(x);
        ys.push(cy + (g + standing) * edge);
      }
      let dstr = `M0 ${ys[0]!.toFixed(1)}`;
      for (let i = 1; i < n - 1; i++) dstr += ` Q${xs[i]!.toFixed(1)} ${ys[i]!.toFixed(1)} ${((xs[i]! + xs[i + 1]!) / 2).toFixed(1)} ${((ys[i]! + ys[i + 1]!) / 2).toFixed(1)}`;
      dstr += ` L${xs[n - 1]!.toFixed(1)} ${cy}`;
      p!.setAttribute("d", dstr);
      d!.setAttribute("cx", String(w - 2));
      d!.setAttribute("cy", String(cy));
    }

    function frame() {
      raf = 0;
      if (!vis || document.hidden) return;
      const r = ln!.getBoundingClientRect();
      const dx = mx < r.left ? r.left - mx : mx > r.right ? mx - r.right : 0;
      const dy = Math.abs(my - (r.top + r.height / 2));
      const dist = Math.hypot(dx, dy);
      const weight = dist >= NEAR ? 0 : 1 - dist / NEAR;
      bumpX = Math.min(r.width, Math.max(0, mx - r.left));
      const side = my >= r.top + r.height / 2 ? -1 : 1;
      const goal = weight > 0 ? side * BUMP * weight * Math.max(0, 1 - Math.abs(my - (r.top + r.height / 2)) / NEAR) : 0;
      bump += (goal - bump) * CHASE;
      wave += (Math.max(-8, Math.min(8, speed * 1.1)) - wave) * CHASE;
      speed *= 0.82;
      if (Math.abs(bump) < SLEEP && goal === 0) bump = 0;
      if (Math.abs(wave) < SLEEP && Math.abs(speed) < SLEEP) wave = 0;
      render(r);
      if (bump !== 0 || wave !== 0 || Math.abs(goal - bump) > SLEEP) raf = requestAnimationFrame(frame);
    }
    const wake = () => {
      if (!raf && !reduced) raf = requestAnimationFrame(frame);
    };
    const onMove = (x: number, y: number) => {
      mx = x;
      my = y;
      wake();
    };
    const onScroll = () => {
      const y = scroller ? scroller.scrollTop : window.scrollY;
      const t = performance.now();
      const dt = t - lastT;
      if (dt > 0) speed = ((y - lastY) / dt) * 16.7;
      lastY = y;
      lastT = t;
      wake();
    };
    lastY = scroller ? scroller.scrollTop : window.scrollY;
    const ro = new ResizeObserver(() => render());
    ro.observe(ln);
    const io = new IntersectionObserver((es) => {
      vis = es.some((e) => e.isIntersecting);
      if (vis) wake();
    }, { rootMargin: "100px" });
    io.observe(el);
    const off = onPointer(onMove);
    (scroller ?? window).addEventListener("scroll", onScroll, { passive: true });
    render();
    return () => {
      off();
      (scroller ?? window).removeEventListener("scroll", onScroll);
      ro.disconnect();
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <button ref={host} className={className ? `cta-line-host ${className}` : "cta-line-host"} {...rest}>
      <span className="cta-label">{children}</span>
      <span ref={line} className="cta-line" aria-hidden="true">
        <svg>
          <path ref={path} />
          <circle ref={dot} r="2.5" />
        </svg>
      </span>
    </button>
  );
}
