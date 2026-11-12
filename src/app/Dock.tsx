// The dock: the things you reach for most, and a landing place for windows you tuck away.
//
// Magnification: every icon reads one shared pointer position and turns its distance from that point into a scale, so the
// icon under the pointer grows a lot and its neighbours a little, and the whole row eases back when you leave. Each scale
// goes through a spring, so the row settles instead of snapping. Neighbours are nudged sideways so growing icons do not
// pile on top of each other. Clicking bounces the icon.
//
// With a stack open the dock tucks itself away and slides up when the pointer goes near the bottom edge.
// It needs a mouse: on touch and on narrow screens it is not drawn (the Menu button has the same actions).

import { animate, AnimatePresence, m, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Mark } from "./Brand";
import { useDockEntries, type DockEntry } from "./dockStore";
import { Icon, Pip } from "./Sprite";
import type { Workspace } from "./store";

const BASE = 52; // px, the icon tile at rest
const SCALE = 1.75; // how big the icon under the pointer gets
const REACH = 118; // px from the pointer before an icon stops reacting
const NUDGE = 30; // px the neighbours are pushed away
const SPRING = { mass: 0.1, stiffness: 190, damping: 13 };
const HIDE_AFTER_MS = 650;
const EDGE = 78; // px from the bottom edge that wakes a hidden dock

function DockItem({ mouseX, label, onClick, active, disabled, children }: { mouseX: MotionValue<number>; label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  const distance = useTransform(mouseX, (px) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? px - (r.left + r.width / 2) : Infinity;
  });
  const grow = useTransform(distance, [-REACH, 0, REACH], [1, SCALE, 1]);
  const scale = useSpring(grow, SPRING);
  const shift = useTransform(distance, (d) => {
    if (!Number.isFinite(d)) return 0;
    if (Math.abs(d) > REACH) return Math.sign(d) * -NUDGE;
    return (-d / REACH) * NUDGE * grow.get();
  });
  const x = useSpring(shift, SPRING);
  const y = useMotionValue(0);
  const tipY = useTransform(scale, (s) => -(s - 1) * BASE);

  return (
    <li className="dock-slot">
      <m.button
        ref={ref}
        type="button"
        className={`dock-item${active ? " on" : ""}`}
        style={{ x, y, scale, transformOrigin: "50% 100%" }}
        disabled={disabled}
        aria-label={label}
        onClick={() => {
          void animate(y, [0, -26, 0], { duration: 0.5, ease: [[0, 0, 0.2, 1], [0.8, 0, 1, 1]] });
          onClick();
        }}
      >
        {children}
      </m.button>
      <m.span className="dock-tip" style={{ y: tipY }} aria-hidden="true">{label}</m.span>
      {active && <span className="dock-dot" aria-hidden="true" />}
    </li>
  );
}

function entryGlyph(e: DockEntry): ReactNode {
  if (e.glyph === "cards") return <Icon name="box" scale={4} />;
  if (e.glyph === "script") return <Icon name="book" scale={4} />;
  return (
    <svg width="40" height="40" viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="3" width="16" height="14" fill="#fff" stroke="#1e1914" strokeWidth="1.5" />
      <rect x="2" y="3" width="16" height="3.5" fill="#1e1914" />
      <rect x="4" y="4.2" width="1.4" height="1.4" fill="#ee7d8c" />
      <rect x="6.4" y="4.2" width="1.4" height="1.4" fill="#f6c453" />
      <rect x="8.8" y="4.2" width="1.4" height="1.4" fill="#8fc9a2" />
      <rect x="4.5" y="9" width="11" height="1.2" fill="#1e1914" />
      <rect x="4.5" y="12" width="7" height="1.2" fill="#1e1914" />
    </svg>
  );
}

export function Dock({ ws }: { ws: Workspace }) {
  const mouseX = useMotionValue(-Infinity);
  const entries = useDockEntries();
  const [near, setNear] = useState(false);
  const hideTimer = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const has = !!ws.stack;
  const p = ws.panels;
  // the stack screen keeps a strip free for the dock, so it only tucks away in the read-only player
  const tucked = has && !near && !!ws.player;

  // the dock wakes when the pointer goes near the bottom edge, and sleeps a moment after it leaves
  useEffect(() => {
    if (!has) return;
    const move = (e: PointerEvent) => {
      const inZone = e.clientY > innerHeight - EDGE || !!root.current?.contains(e.target as Node);
      if (inZone) {
        clearTimeout(hideTimer.current);
        setNear(true);
      } else {
        clearTimeout(hideTimer.current);
        hideTimer.current = window.setTimeout(() => setNear(false), HIDE_AFTER_MS);
      }
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      clearTimeout(hideTimer.current);
    };
  }, [has]);

  // when a window lands in the dock, show it for a moment so you see where it went
  const count = useRef(entries.length);
  useEffect(() => {
    if (entries.length > count.current) {
      setNear(true);
      clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setNear(false), 1600);
    }
    count.current = entries.length;
  }, [entries.length]);

  const toggle = (k: "library" | "msgbox") => () => {
    ws.panels[k] = !ws.panels[k];
    ws.emit();
  };

  return (
    <m.div
      ref={root}
      className="dock-wrap"
      initial={false}
      animate={{ y: tucked ? 92 : 0, opacity: tucked ? 0.0 : 1 }}
      transition={{ type: "spring", bounce: 0.12, visualDuration: 0.4 }}
      onFocusCapture={() => setNear(true)}
      onBlurCapture={() => has && setNear(false)}
    >
      <m.nav
        className="dock"
        aria-label="Dock"
        onPointerMove={(e) => mouseX.set(e.clientX)}
        onPointerLeave={() => mouseX.set(-Infinity)}
      >
        <ul>
          <DockItem mouseX={mouseX} label="Desktop" active={!has} onClick={() => ws.goHome()}>
            <Mark size={36} />
          </DockItem>
          <DockItem mouseX={mouseX} label="Stacks" active={!!p.library} onClick={toggle("library")}>
            <Icon name="box" scale={4} />
          </DockItem>
          <DockItem mouseX={mouseX} label="Make a stack with AI" active={p.ai === "create"} onClick={() => ws.openAi("create")}>
            <Icon name="star" scale={4} />
          </DockItem>
          <DockItem mouseX={mouseX} label="Message box" disabled={!has} active={!!p.msgbox} onClick={toggle("msgbox")}>
            <Icon name="talk" scale={4} />
          </DockItem>
          <DockItem mouseX={mouseX} label="HyperTalk reference" active={!!p.reference} onClick={() => ((ws.panels.reference = p.reference ? null : { query: "" }), ws.emit())}>
            <Icon name="book" scale={4} />
          </DockItem>
          <DockItem mouseX={mouseX} label="Take the tour" onClick={() => void ws.startTour()}>
            <Pip mood="wave" scale={3} />
          </DockItem>
          {entries.length > 0 && <li className="dock-sep" aria-hidden="true" />}
          <AnimatePresence initial={false}>
            {entries.map((e) => (
              <m.li key={e.id} className="dock-slot dock-min" initial={{ opacity: 0, scale: 0.2 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.2, transition: { duration: 0.14 } }} transition={{ type: "spring", bounce: 0.3, visualDuration: 0.4 }} layout={false}>
                <button type="button" className="dock-item min" aria-label={`Show ${e.title}`} onClick={e.restore}>
                  {entryGlyph(e)}
                  <span className="dock-min-label">{e.title}</span>
                </button>
                <span className="dock-tip" aria-hidden="true">{e.title}</span>
              </m.li>
            ))}
          </AnimatePresence>
          <li className="dock-end" data-dock-end aria-hidden="true" />
        </ul>
      </m.nav>
    </m.div>
  );
}
