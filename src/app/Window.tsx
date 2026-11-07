import { useEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  x?: number;
  y?: number;
  label?: string;
}

/** A draggable window with a striped title bar. Esc closes it when focus is inside. */
export function Window({ title, onClose, children, width = 420, x = 120, y = 70, label }: Props) {
  const [pos, setPos] = useState({ x, y });
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>("textarea, input, select, button:not(.win-close)");
    first?.focus();
  }, []);

  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    setPos({ x: Math.max(0, Math.min(window.innerWidth - 80, e.clientX - drag.current.dx)), y: Math.max(28, Math.min(window.innerHeight - 40, e.clientY - drag.current.dy)) });
  };
  const up = () => {
    drag.current = null;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
  };

  return (
    <div
      ref={ref}
      className="win"
      role="dialog"
      aria-label={label ?? title}
      style={{ left: Math.min(pos.x, Math.max(0, window.innerWidth - Math.min(width, window.innerWidth - 20) - 10)), top: pos.y, width: Math.min(width, window.innerWidth - 20) }}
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
          if ((e.target as HTMLElement).closest(".win-close")) return;
          drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
        }}
      >
        <button className="win-close" onClick={onClose} aria-label={`Close ${title}`} />
        <span>{title}</span>
      </div>
      <div className="win-body">{children}</div>
    </div>
  );
}
