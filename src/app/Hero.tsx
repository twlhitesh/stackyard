// The first-screen illustration: a night yard, a stack of cards, a lantern and Pip waving on top.
// Everything is drawn here with simple shapes, so the art is original and stays crisp.
// The scene is tall (lots of sky) and anchored at the bottom, so it can fill a tall column on a
// desktop and be cropped to a short strip on a phone without losing the stack, Pip or the moon.

import { PALETTE as P } from "./palette";
import { pipRows } from "./Sprite";

const TOP = -110; // the sky goes up this far above the ground scene
const W = 160;
const H = 120;

function stars(n: number): [number, number, number][] {
  let s = 7;
  const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  return Array.from({ length: n }, () => [Math.floor(r() * W), Math.floor(TOP + r() * (80 - TOP)), r() > 0.85 ? 2 : 1]);
}

export function Hero() {
  const pip = pipRows("wave");
  return (
    <svg className="hero" viewBox={`0 ${TOP} ${W} ${H - TOP}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" role="img" aria-label="Pip, a little card with a face, waves from the top of a stack of cards in a moonlit yard">
      <rect y={TOP} width={W} height={H - TOP} fill={P.desk} />
      {/* bands of slightly lighter sky near the horizon */}
      <rect y={60} width={W} height={30} fill={P.deskDot} opacity={0.35} />
      {stars(70).map(([x, y, s], i) => <rect key={i} x={x} y={y} width={s} height={s} fill={P.lantern} className={i % 5 === 0 ? "twinkle" : undefined} style={{ animationDelay: `${(i % 7) * 0.4}s` }} />)}
      {/* a shooting star */}
      <g className="shooting">
        {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={30 + i * 3} y={-60 + i} width={2} height={1} fill={i === 5 ? P.paper : P.lantern} />)}
      </g>
      {/* moon with craters */}
      <circle cx={126} cy={38} r={13} fill={P.lantern} />
      <circle cx={121} cy={34} r={2.5} fill={P.paperDeep} />
      <circle cx={131} cy={43} r={2} fill={P.paperDeep} />
      {/* hills */}
      <path d="M0 92 Q 40 74 80 88 T 160 84 V120 H0 Z" fill={P.deskDot} />
      <rect y={104} width={W} height={16} fill={P.ink} />
      {/* fence */}
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x={6 + i * 8} y={92} width={2} height={12} fill={P.ink} />)}
      <rect x={4} y={96} width={70} height={2} fill={P.ink} />
      {/* the stack of cards */}
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={86 - i * 2} y={84 - i * 7} width={46} height={24} fill={P.ink} />
          <rect x={87 - i * 2} y={85 - i * 7} width={44} height={22} fill={i === 3 ? P.card : P.paper} />
          {i === 3 && [0, 1, 2].map((l) => <rect key={l} x={84} y={68 + l * 5} width={l === 0 ? 26 : 36} height={1} fill={P.ink} />)}
        </g>
      ))}
      {/* a lantern on a post */}
      <rect x={140} y={70} width={2} height={34} fill={P.ink} />
      <rect x={136} y={66} width={10} height={2} fill={P.ink} />
      <rect x={137} y={68} width={8} height={9} fill={P.ink} />
      <rect x={138} y={69} width={6} height={7} fill={P.lantern} className="flicker" />
      <circle cx={141} cy={72} r={9} fill={P.lantern} opacity={0.18} />
      {/* Pip on top of the stack */}
      <g transform="translate(96 48)" className="hero-pip">
        {pip.flatMap((row, y) => [...row].map((ch, x) => {
          const fill = ch === "k" ? P.ink : ch === "w" ? P.card : ch === "o" ? P.pumpkin : null;
          return fill ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} /> : null;
        }))}
      </g>
    </svg>
  );
}
