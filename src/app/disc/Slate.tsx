// The composer: a chalk slate hanging on two strings from a branch in the middle of the desk. You write the
// description on it in chalk, and while the AI works the slate shows the burn (BurnPanel, drawn in chalk). It sways
// a little all the time, and when you press Enter it gets a tug, as the words fall off it into the burner below.
// The pictures were generated for Stackyard (scripts/desk-photos.ts) and cut out by scripts/hang-cut.mjs.

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { BRANCH, SLATE } from "./hangArt";

/** Where the branch's underside is at scene x, given where the branch picture is drawn and at what width. */
export function branchUnderside(x: number, at: { x: number; y: number; w: number }): number {
  const k = at.w / BRANCH.width;
  const px = (x - at.x) / k;
  const pts = BRANCH.underside;
  let i = pts.findIndex(([qx]) => qx >= px);
  if (i <= 0) i = Math.max(1, i < 0 ? pts.length - 1 : 1);
  const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!;
  const t = x1 === x0 ? 0 : Math.max(0, Math.min(1, (px - x0) / (x1 - x0)));
  return at.y + (y0 + (y1 - y0) * t) * k;
}

export function Branch({ at }: { at: { x: number; y: number; w: number } }) {
  return <img className="ds-branch" src={BRANCH.src} alt="" draggable={false} aria-hidden="true" style={{ left: at.x, top: at.y, width: at.w, height: (BRANCH.height * at.w) / BRANCH.width }} />;
}

export function Slate({ cx, top, w, branch, tug, children }: {
  /** the slate's centre, and its top edge (the top of the screw eyes) */
  cx: number;
  top: number;
  w: number;
  /** the branch it hangs from */
  branch: { x: number; y: number; w: number };
  /** a number that changes on every tug (Enter) */
  tug: number;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  // the tug: pulled down and forward by the words leaving it, then a swing that dies away
  useEffect(() => {
    const el = box.current;
    if (!tug || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = el.animate(
      [
        { transform: "rotate(0deg) translateY(0)" },
        { transform: "rotate(1.6deg) translateY(5px)", offset: 0.14 },
        { transform: "rotate(-1.2deg) translateY(1px)", offset: 0.36 },
        { transform: "rotate(0.7deg) translateY(0)", offset: 0.58 },
        { transform: "rotate(-0.3deg)", offset: 0.8 },
        { transform: "rotate(0deg)" },
      ],
      { duration: 1700, easing: "ease-out" },
    );
    return () => a.cancel();
  }, [tug]);
  const k = w / SLATE.width;
  const h = SLATE.height * k;
  const left = cx - w / 2;
  // each string goes from its screw eye straight up to the bark just above it; the higher tie sets the pivot
  const ties = SLATE.eyes.map(([ex, ey]) => {
    const x = left + ex * k;
    return { x, y: branchUnderside(x, branch) - 3, ey: top + ey * k };
  });
  const pivotY = Math.min(...ties.map((t) => t.y));
  const s = SLATE.surface;
  const style = { left, top: pivotY, width: w, height: top + h - pivotY, "--pivot": `${w / 2}px 0px` } as CSSProperties;
  return (
    <div ref={box} className="ds-hang" style={style}>
      <div className="ds-hang-sway">
      <svg className="ds-strings" width={w} height={top - pivotY + 14} aria-hidden="true">
        {ties.map((t, i) => (
          <g key={i}>
            <path d={`M${t.x - left} ${t.y - pivotY} L${t.x - left} ${t.ey - pivotY + 4}`} className="ds-twine" />
            {/* the knot round the branch */}
            <ellipse cx={t.x - left} cy={t.y - pivotY + 1} rx={4.2} ry={3} className="ds-knot" />
          </g>
        ))}
      </svg>
      <div className="ds-slate" style={{ top: top - pivotY, width: w, height: h }}>
        <img src={SLATE.src} alt="" draggable={false} aria-hidden="true" />
        <div className="ds-slate-surface" style={{ left: s.x * k, top: s.y * k, width: s.w * k, height: s.h * k }}>{children}</div>
      </div>
      </div>
    </div>
  );
}
