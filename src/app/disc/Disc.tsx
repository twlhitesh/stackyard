// The colour band for each example disc, and BurnDisc: the shiny data side of a disc, shown in the AI window while the AI writes a new one.

import type { CSSProperties } from "react";

/** The label band for each example. Frame palette only; the printed card itself stays black and white. */
export const TINT: Record<string, string> = {
  tour: "#f6c453",
  kitchen: "#4a3d6e",
  ghost: "#1b1530",
  poem: "#f2832e",
  lights: "#8fc9a2",
  hunt: "#3a4f7a",
  shop: "#ee7d8c",
  built: "#6b5f57",
};

/**
 * The data side of a writable disc while the AI burns it: the dye is darker wherever it is written, a bright ring
 * marks the laser, and the disc spins. `burnt` runs from 0 (nothing written) to 1 (full).
 */
export function BurnDisc({ burnt }: { burnt: number }) {
  // written area: from the hub (radius 19%) out to the edge of the data area (radius 48%), as a share of the diameter
  const edge = 19 + Math.max(0, Math.min(1, burnt)) * 29;
  return (
    <span className="burn" style={{ "--edge": `${edge.toFixed(2)}%` } as CSSProperties} aria-hidden="true">
      <span className="disc-shadow" />
      <span className="disc-art burn-art">
        <span className="burn-spin">
          <span className="burn-dye" />
          <span className="burn-done" />
          <span className="burn-glint" />
        </span>
        <span className="burn-laser" />
        <span className="disc-hub" />
      </span>
    </span>
  );
}
