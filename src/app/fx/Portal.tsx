// The portal on the website: rings of HyperTalk turning in the right half of the hero.
//   hover        letters near the pointer melt into dots
//   click        a small ripple
//   click & hold the rings tighten and tremble, the words warm to lantern yellow; let go when it says "Release"
//   release      a ripple leaves the middle, the rings dive in and the screen irises open onto the computer
// Keyboard: Enter or Space dives straight away. Everything else on the page still works without it.

import { useEffect, useRef, useState } from "react";
import { navigate } from "../route";
import { whenReady } from "../ready";
import { PortalMascot } from "./PortalMascot";
import { createPortal, type Phase, type Portal as PortalApi } from "./portalRings";

const SAYS: Record<Phase, string> = { idle: "Click & hold", holding: "Keep holding", charged: "Let go" };
const DIVE_MS = 640;
const DROP_MS = 520; // how long Pip falls before the screen switches (matches .pm-drop in site.css)

export function Portal({ scroller, to = "/stackyard" }: { scroller: React.RefObject<HTMLElement | null>; to?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const api = useRef<PortalApi | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [entered, setEntered] = useState(false);
  const [awake, setAwake] = useState(false);
  const [coarse] = useState(() => matchMedia("(pointer: coarse)").matches);

  const go = () => {
    const el = host.current, p = api.current;
    if (!el) return;
    if (el.dataset.diving) return;
    const r = el.getBoundingClientRect();
    el.dataset.diving = "1";
    void p?.dive(DIVE_MS + DROP_MS);
    // the glove lets go and Pip drops into the rings first; then the iris opens from where he fell
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => navigate(to, { iris: { x: r.left + r.width / 2, y: r.top + r.height / 2 } }), reduced ? 0 : DROP_MS);
  };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const p = createPortal(el, {
      background: "#1b1530",
      ink: "#fbf6ec",
      hot: "#f6c453",
      onPhase: setPhase,
      onCharge: (c) => el.style.setProperty("--charge", c.toFixed(3)),
      onRelease: (charged) => charged && goRef.current(),
    });
    api.current = p;
    if (!p) return;
    let gone = false;
    void whenReady.then(() => {
      if (gone) return;
      p.play();
      setEntered(true);
      setTimeout(() => !gone && setAwake(true), 1000); // Pip wakes once the rings reach the middle
    });
    const sc = scroller.current;
    const onScroll = () => {
      box.current = null;
      p.setScroll(sc ? sc.scrollTop : window.scrollY);
    };
    const onResize = () => (box.current = null);
    window.addEventListener("resize", onResize);
    (sc ?? window).addEventListener("scroll", onScroll, { passive: true });
    return () => {
      gone = true;
      (sc ?? window).removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      p.destroy();
      api.current = null;
    };
  }, [scroller]);

  // the panel's position is measured when the pointer comes in and after scrolls and resizes, not on every move
  const box = useRef<DOMRect | null>(null);
  const at = (e: React.PointerEvent) => {
    const r = (box.current ??= host.current!.getBoundingClientRect());
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const follow = (x: number, y: number) => {
    // the label keeps inside the panel so it never hangs over the page edge
    const w = host.current!.clientWidth;
    const h = host.current!;
    h.style.setProperty("--lx", ((x / w - 0.5) * 2).toFixed(3));
    h.style.setProperty("--ly", ((y / h.clientHeight - 0.5) * 2).toFixed(3));
    // Pip looks in whole pixels, so his eyes stay on the pixel grid
    h.style.setProperty("--ex", String(Math.round((x / w - 0.5) * 2 * 1.4)));
    h.style.setProperty("--ey", String(Math.round((y / h.clientHeight - 0.5) * 2 * 1.4)));
    label.current?.style.setProperty("transform", `translate(${Math.min(x + 18, w - 150)}px, ${y + 18}px)`);
  };

  const hint = coarse && phase === "idle" ? "Tap & hold" : SAYS[phase];

  return (
    <div
      ref={host}
      className="portal"
      data-phase={phase}
      role="button"
      tabIndex={0}
      aria-label={`${hint}. Hold the rings, then let go! Enter Stackyard by holding the mouse button on the rings and letting go, or press Enter.`}
      onPointerEnter={(e) => {
        const [x, y] = at(e);
        api.current?.pointerEnter(x, y);
        follow(x, y);
        host.current!.dataset.hover = "1";
      }}
      onPointerMove={(e) => {
        const [x, y] = at(e);
        api.current?.pointerMove(x, y);
        follow(x, y);
      }}
      onPointerLeave={() => {
        api.current?.pointerLeave();
        delete host.current!.dataset.hover;
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        host.current!.setPointerCapture(e.pointerId);
        api.current?.pointerDown();
      }}
      onPointerUp={(e) => {
        host.current!.releasePointerCapture(e.pointerId);
        api.current?.pointerUp();
      }}
      onPointerCancel={() => api.current?.pointerCancel()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          go();
        }
      }}
    >
      <div ref={label} className="portal-label" aria-hidden="true">
        <span>{hint}</span>
        <i />
      </div>
      <PortalMascot phase={phase} awake={awake} entered={entered} />
    </div>
  );
}
