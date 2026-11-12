// A canvas of ink wave lines that sits behind its children. Pauses when off screen or when the tab is hidden.

import { useEffect, useRef, type ReactNode } from "react";
import { createWaveField, type WaveOptions } from "./waveLines";

export function WaveField({ className, children, ...opts }: WaveOptions & { className?: string; children?: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = host.current, cv = canvas.current;
    if (!el || !cv) return;
    const field = createWaveField(cv, opts);
    const io = new IntersectionObserver((es) => es.forEach((e) => field.setVisible(e.isIntersecting)), { rootMargin: "100px" });
    io.observe(el);
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      field.pointer(e.clientX - r.left, e.clientY - r.top);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      io.disconnect();
      field.destroy();
    };
    // the options are fixed for the life of the component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={host} className={className ? `wave-field ${className}` : "wave-field"}>
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </div>
  );
}
