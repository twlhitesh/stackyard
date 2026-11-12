// The eye of the portal: Pip, held over the rings by a glove that comes down from the top of the panel.
//
//   the glove   drawn in the style of the old home-page glove (4px ink line, cream, dithered shade, striped cuff),
//               hanging down on a pumpkin sleeve. Its thumb and index finger pinch the top of Pip's card.
//   Pip         a full body: his card (a solid 3D slab with a face floating just in front of it), arms with mitts,
//               legs with shoes. He dangles from the pinch and swings like a pendulum; his legs swing too.
//   pointer     he turns toward it and his eyes follow it.
//   hold        he struggles: legs kick, arms flail, the swing grows, the glove shakes.
//   full hold   he cheers, kicking happily, with a warm glow.
//   let go      the finger and thumb open, Pip drops into the middle of the rings, and the glove goes back up.
//
// Original art, no libraries, no outside assets. Sizes are in --u (one pixel of Pip), so it scales with the panel.

import { useMemo, type ReactElement } from "react";
import { PALETTE } from "../palette";
import type { Phase } from "./portalRings";

type Mood = "asleep" | "idle" | "strain" | "cheer";

const INK = PALETTE.ink, CARD = PALETTE.card, FOLD = PALETTE.paperDeep, LINE = PALETTE.pumpkin, BLUSH = PALETTE.rose, SWEAT = "#bfe3f5", SHOE = "#4a3d6e";
const SLICES = 8;

// ---------- Pip's card ----------
const L = 3, R = 16, T = 1, B = 17;
const inCard = (x: number, y: number) => x >= L && x <= R && y >= T && y <= B && x - y <= 11;
const isEdge = (x: number, y: number) => !inCard(x - 1, y) || !inCard(x + 1, y) || !inCard(x, y - 1) || !inCard(x, y + 1) || (x === 12 && y <= 5) || (y === 5 && x >= 12);
const isFlap = (x: number, y: number) => x >= 13 && y <= 4 && x - y < 11;

function cardRects(side: "front" | "back" | "slice"): ReactElement[] {
  const colorAt = (x: number, y: number) => {
    if (side === "slice") return INK;
    if (isEdge(x, y)) return INK;
    if (isFlap(x, y)) return FOLD;
    if (side === "front") return y === 6 && x >= 5 && x <= 14 ? LINE : CARD;
    return y >= 7 && y <= 15 && y % 2 === 1 && x >= 5 && x <= 14 ? FOLD : CARD;
  };
  // one <path> per colour instead of hundreds of <rect>s: far fewer nodes to style and paint
  const paths = new Map<string, string>();
  for (let y = T; y <= B; y++) {
    for (let x = L; x <= R; ) {
      if (!inCard(x, y)) {
        x++;
        continue;
      }
      const fill = colorAt(x, y);
      let run = 1;
      while (x + run <= R && inCard(x + run, y) && colorAt(x + run, y) === fill) run++;
      paths.set(fill, `${paths.get(fill) ?? ""}M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  }
  return [...paths].map(([fill, d]) => <path key={fill} d={d} fill={fill} />);
}

const px = (x: number, y: number, w = 1, h = 1, fill: string = INK, key?: string) => <rect key={key ?? `${x}.${y}.${w}.${h}`} x={x} y={y} width={w} height={h} fill={fill} />;
/** A round mitt: a 3 by 3 ink ring with a cream middle, centred on (x, y). */
const mitt = (x: number, y: number, k: string) => (
  <g key={k}>
    {px(x - 1, y - 1, 3, 3, INK, `${k}o`)}
    {px(x, y, 1, 1, "#fbf6ec", `${k}i`)}
  </g>
);
const Layer = ({ className, children }: { className: string; children: React.ReactNode }) => (
  <svg className={`p3-layer ${className}`} viewBox="0 0 20 26" shapeRendering="crispEdges">{children}</svg>
);

// ---------- the glove, hanging from the top: palm toward you, three fingers curled, thumb and index pinching ----------
// Drawn in its own units; the pinch (where the fingertips meet) is at (100, 334).
function Glove() {
  return (
    <svg className="pm-glove" viewBox="0 -700 260 1060" aria-hidden="true">
      <defs>
        <pattern id="pm-glove-dither" width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="2" height="2" fill="#1e1914" />
          <rect x="2" y="2" width="2" height="2" fill="#1e1914" />
        </pattern>
        <pattern id="pm-glove-cuff" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#fbf6ec" />
          <rect width="6" height="2" fill="#1e1914" />
        </pattern>
      </defs>
      <g strokeWidth="4" stroke="#1e1914" strokeLinejoin="round" strokeLinecap="round" fill="#fbf6ec">
        {/* sleeve and cuff */}
        <rect x="80" y="-700" width="116" height="712" fill={PALETTE.pumpkin} />
        <rect x="95" y="-700" width="10" height="700" fill={PALETTE.lantern} stroke="none" />
        <rect x="66" y="0" width="142" height="74" rx="8" fill="url(#pm-glove-cuff)" />
        {/* palm */}
        <path d="M62 70 H212 V190 Q212 232 172 232 H102 Q62 232 62 190 Z" />
        {/* three curled fingers along the bottom of the palm, to the right of the index finger */}
        <g><rect x="134" y="198" width="32" height="56" rx="16" /><path d="M142 232h16" fill="none" strokeWidth="3" /></g>
        <g><rect x="164" y="194" width="30" height="50" rx="15" /><path d="M171 224h16" fill="none" strokeWidth="3" /></g>
        <g><rect x="190" y="188" width="26" height="42" rx="13" /><path d="M196 214h14" fill="none" strokeWidth="3" /></g>
        <path d="M194 76 H212 V190 Q212 218 194 228 Z" fill="url(#pm-glove-dither)" stroke="none" opacity=".35" />
        {/* index finger: from the palm, nearly straight down, its tip just right of the pinch */}
        <g className="pg-index">
          <g transform="rotate(2.3 112 200)"><rect x="93" y="181" width="38" height="162" rx="19" /><path d="M103 246h18" fill="none" strokeWidth="3" /><path d="M103 288h18" fill="none" strokeWidth="3" /></g>
        </g>
        {/* thumb: from the side of the palm, slanting in so its tip meets the index tip: a V, pinching */}
        <g className="pg-thumb">
          <g transform="rotate(-8.4 58 140)"><rect x="40" y="122" width="36" height="234" rx="18" /><path d="M49 262h18" fill="none" strokeWidth="3" /></g>
        </g>
      </g>
    </svg>
  );
}

export function PortalMascot({ phase, awake, entered = true }: { phase: Phase; awake: boolean; entered?: boolean }) {
  const front = useMemo(() => cardRects("front"), []);
  const back = useMemo(() => cardRects("back"), []);
  const slice = useMemo(() => cardRects("slice"), []);
  const mood: Mood = !awake ? "asleep" : phase === "holding" ? "strain" : phase === "charged" ? "cheer" : "idle";
  const excited = mood === "strain" || mood === "cheer";

  const eyes =
    mood === "asleep" ? <>{px(6, 9, 2)}{px(11, 9, 2)}</>
    : mood === "strain" ? <>{px(6, 8)}{px(7, 9)}{px(6, 10)}{px(12, 8)}{px(11, 9)}{px(12, 10)}</>
    : (
      <g className="pm-look">
        <g className="pm-blink">
          {px(6, 8, 2, 3)}{px(11, 8, 2, 3)}{px(6, 8, 1, 1, CARD, "hl1")}{px(11, 8, 1, 1, CARD, "hl2")}
        </g>
      </g>
    );
  const mouth =
    mood === "asleep" ? px(9, 12)
    : mood === "strain" ? <>{px(7, 13)}{px(8, 12)}{px(9, 13)}{px(10, 12)}{px(11, 13)}</>
    : mood === "cheer" ? <>{px(8, 12, 3, 3)}{px(9, 14, 1, 1, BLUSH, "tongue")}</>
    : <>{px(7, 12)}{px(8, 13, 3, 1)}{px(11, 12)}</>;
  const cheeks = excited ? <>{px(4, 11, 2, 2, BLUSH, "c1")}{px(13, 11, 2, 2, BLUSH, "c2")}</> : <>{px(4, 11, 2, 1, BLUSH, "c1")}{px(13, 11, 2, 1, BLUSH, "c2")}</>;

  // arms: hanging down and out while he dangles, flung up when he struggles or cheers
  const arms = excited ? (
    <>
      <g className="pm-arm-l">{px(2, 10)}{px(1, 9)}{px(0, 8)}{mitt(-1, 6, "ml")}</g>
      <g className="pm-arm-r">{px(17, 10)}{px(18, 9)}{px(19, 8)}{mitt(20, 6, "mr")}</g>
    </>
  ) : (
    <>
      <g className="pm-arm-l">{px(2, 10)}{px(1, 11)}{px(1, 12)}{px(0, 13)}{mitt(0, 15, "ml")}</g>
      <g className="pm-arm-r pm-arm-down">{px(17, 10)}{px(18, 11)}{px(18, 12)}{px(19, 13)}{mitt(19, 15, "mr")}</g>
      <g className="pm-arm-r pm-arm-wave">{px(17, 10)}{px(18, 9)}{px(19, 8)}{mitt(20, 6, "mw")}</g>
    </>
  );
  const legs = (
    <>
      <g className="pm-leg-l">{px(7, 18, 1, 6)}{px(5, 24, 3, 2, SHOE, "sl")}{px(5, 24, 1, 1, "#fbf6ec", "sl2")}</g>
      <g className="pm-leg-r">{px(12, 18, 1, 6)}{px(12, 24, 3, 2, SHOE, "sr")}{px(14, 24, 1, 1, "#fbf6ec", "sr2")}</g>
    </>
  );

  return (
    <div className="pm" data-mood={mood} data-in={entered || undefined} aria-hidden="true">
      <div className="pm-rig">
        <div className="pm-shake">
          <div className="pm-pip">
            <div className="p3-glow" />
            <div className="pm-swing">
              <div className="p3-scene">
                <div className="p3-spin">
                  <div className="p3-tilt">
                    <Layer className="p3-legs">{legs}</Layer>
                    <Layer className="p3-back"><g transform="matrix(-1 0 0 1 20 0)">{back}</g></Layer>
                    {Array.from({ length: SLICES }, (_, i) => (
                      <svg key={i} className="p3-layer p3-slice" viewBox="0 0 20 26" shapeRendering="crispEdges" style={{ ["--i" as string]: i + 1 }}>{slice}</svg>
                    ))}
                    <Layer className="p3-arms">{arms}</Layer>
                    <Layer className="p3-front">{front}</Layer>
                    <div className="p3-shine" />
                    <Layer className="p3-cheeks">{cheeks}</Layer>
                    <Layer className="p3-face">{eyes}{mouth}</Layer>
                    <Layer className="p3-extra">
                      {mood === "strain" && <g className="pm-sweat">{px(15, 7, 1, 1, SWEAT, "s1")}{px(15, 8, 1, 2, SWEAT, "s2")}</g>}
                      {mood === "asleep" && <g className="pm-z">{px(17, 3, 3, 1, "#fbf6ec", "z1")}{px(18, 4, 1, 1, "#fbf6ec", "z2")}{px(17, 5, 3, 1, "#fbf6ec", "z3")}</g>}
                    </Layer>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <Glove />
        </div>
      </div>
      <p className="pm-say">Hold the rings, then let go!</p>
    </div>
  );
}
