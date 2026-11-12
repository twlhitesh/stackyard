import { m } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDockWindow } from "./dockStore";
import { Lights } from "./Lights";
import { uiSound } from "./sound";
import { soundOnFromSettings } from "./useUiSounds";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  x?: number;
  y?: number;
  label?: string;
  /** "right": open against the right edge, under the menu bar, so the card stays uncovered and usable. */
  dock?: "right";
  className?: string;
}

const EDGE = 14;
const SPRING = { type: "spring", bounce: 0.14, visualDuration: 0.42 } as const;

/**
 * A draggable window with red, yellow and green controls. Dragging follows the pointer exactly (no spring on the
 * position while it is held). Yellow collapses it toward the dock; green grows it and puts it back. Esc closes it
 * when focus is inside.
 */
export function Window({ title, onClose, children, width = 420, x = 120, y = 70, label, dock, className }: Props) {
  const w = Math.min(width, window.innerWidth - 20);
  const [pos, setPos] = useState(() => (dock === "right" ? { x: window.innerWidth - w - EDGE, y: barHeight() + EDGE } : { x, y }));
  const [zoomed, setZoomed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const dw = useDockWindow(title, "window");

  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>("textarea, input, select, button:not(.light)");
    first?.focus();
    // a window opens and closes with a rising and a falling pair of notes
    if (soundOnFromSettings()) uiSound("open");
    return () => void (soundOnFromSettings() && uiSound("close"));
  }, []);
  useEffect(() => {
    dw.ref.current = ref.current;
  });

  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    setPos({ x: Math.max(0, Math.min(window.innerWidth - 80, e.clientX - drag.current.dx)), y: Math.max(28, Math.min(window.innerHeight - 40, e.clientY - drag.current.dy)) });
  };
  const up = () => {
    drag.current = null;
    setDragging(false);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
  };

  const zw = Math.min(window.innerWidth - 40, 1040);
  const geo = zoomed
    ? { left: Math.max(10, (window.innerWidth - zw) / 2), top: barHeight() + 14, width: zw }
    : { left: Math.min(pos.x, Math.max(0, window.innerWidth - w - 10)), top: pos.y, width: w };
  const t = dragging ? { duration: 0 } : SPRING;

  return (
    <m.div
      ref={ref}
      className={className ? `win ${className}` : "win"}
      role="dialog"
      aria-label={label ?? title}
      inert={dw.minimized}
      style={{ transformOrigin: dw.origin ?? (dock === "right" ? "100% 0%" : "50% 0%"), pointerEvents: dw.minimized ? "none" : undefined }}
      // opens from where it sits and leaves the way it came (docked windows slide to their edge)
      initial={{ ...geo, opacity: 0, scale: 0.95, y: dock === "right" ? 0 : 10, x: dock === "right" ? 28 : 0, filter: "blur(5px)" }}
      animate={{ ...geo, opacity: dw.minimized ? 0 : 1, scale: dw.minimized ? 0.05 : 1, y: 0, x: 0, filter: dw.minimized ? "blur(2px)" : "blur(0px)" }}
      exit={{ opacity: 0, scale: 0.97, y: dock === "right" ? 0 : 6, x: dock === "right" ? 20 : 0, filter: "blur(3px)", transition: { duration: 0.15 } }}
      transition={{ default: SPRING, left: t, top: t, width: t, opacity: { duration: dw.minimized ? 0.32 : 0.18 }, scale: dw.minimized ? { type: "spring", stiffness: 190, damping: 24 } : SPRING }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        className="win-title"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest(".lights") || zoomed) return;
          drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
          setDragging(true);
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
        }}
        onDoubleClick={(e) => !(e.target as HTMLElement).closest(".lights") && setZoomed((z) => !z)}
      >
        <Lights onClose={onClose} closeLabel={`Close ${title}`} onMinimize={dw.available ? dw.minimize : undefined} onZoom={() => setZoomed((z) => !z)} zoomed={zoomed} />
        <span>{title}</span>
      </div>
      <div className="win-body">{children}</div>
    </m.div>
  );
}

function barHeight() {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bar-h"));
  return Number.isFinite(v) ? v : 44;
}
