// The moment you press Enter in the composer: your words lift off the paper one by one and pour into the burner,
// shrinking into the spindle, and the burner lights up as they arrive. Then the blank disc drops in (Burner.tsx).
// It is drawn in screen pixels on top of everything, over the exact place the words were in the box.

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";

export interface FeedShot {
  text: string;
  /** the text box, in screen pixels */
  box: { left: number; top: number; width: number; height: number };
  /** its font size and padding, in screen pixels */
  font: number;
  family: string;
  color: string;
  lineHeight: number;
  padX: number;
  padY: number;
  /** the burner's spindle, in screen pixels */
  to: { x: number; y: number };
}

/** how long the words take to pour in, start to finish */
export const FEED_MS = 760;

export function Feed({ shot }: { shot: FeedShot }) {
  const box = useRef<HTMLDivElement>(null);
  const words = shot.text.split(/(\s+)/).slice(0, 120);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const spans = [...el.querySelectorAll<HTMLElement>("[data-w]")];
    spans.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      s.style.setProperty("--dx", `${(shot.to.x - (r.left + r.width / 2)).toFixed(1)}px`);
      s.style.setProperty("--dy", `${(shot.to.y - (r.top + r.height / 2)).toFixed(1)}px`);
      // the first words go first; past the box's last line they were scrolled out of sight, so they stay hidden
      s.style.animationDelay = `${Math.min(i * 22, 360)}ms`;
      if (r.top > shot.box.top + shot.box.height - 4) s.style.visibility = "hidden";
    });
    // start at once: a forced layout puts every word at its place in the box, then they go
    void el.offsetWidth;
    el.classList.add("go");
  }, [shot]);
  const style: CSSProperties = { left: shot.box.left, top: shot.box.top, width: shot.box.width, padding: `${shot.padY}px ${shot.padX}px`, fontSize: shot.font, fontFamily: shot.family, lineHeight: `${shot.lineHeight}px`, ["--c0" as string]: shot.color };
  let n = 0;
  return createPortal(
    <div ref={box} className="ds-pour" style={style} aria-hidden="true">
      {words.map((w, i) => (/^\s+$/.test(w) ? w : <span key={i} data-w={n++}>{w}</span>))}
    </div>,
    document.body,
  );
}
