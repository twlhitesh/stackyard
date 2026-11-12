// The Stackyard mark: Pip's card in front of two more, fanned like a stack someone just set down.

import { PALETTE as P } from "./palette";

export function Mark({ size = 22, title }: { size?: number; title?: string }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 24 24" shapeRendering="crispEdges" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {/* back card */}
      <rect x="9" y="1" width="13" height="16" fill={P.lantern} />
      <rect x="9" y="1" width="13" height="16" fill="none" stroke={P.ink} strokeWidth="1.5" />
      {/* middle card */}
      <rect x="5" y="4" width="13" height="16" fill={P.pumpkin} />
      <rect x="5" y="4" width="13" height="16" fill="none" stroke={P.ink} strokeWidth="1.5" />
      {/* Pip's card, with a folded corner and a face */}
      <path d="M1 7 H11 L15 11 V23 H1 Z" fill={P.paper} stroke={P.ink} strokeWidth="1.5" />
      <path d="M11 7 V11 H15" fill="none" stroke={P.ink} strokeWidth="1.5" />
      <rect x="4" y="14" width="2" height="2" fill={P.ink} />
      <rect x="9" y="14" width="2" height="2" fill={P.ink} />
      <rect x="5" y="18" width="5" height="1.5" fill={P.ink} />
    </svg>
  );
}

export function Wordmark({ onHome }: { onHome?: () => void }) {
  const body = (
    <>
      <Mark />
      <span className="wordmark-text">Stackyard</span>
    </>
  );
  return onHome ? (
    <button className="wordmark" onClick={onHome} aria-label="Stackyard home">
      {body}
    </button>
  ) : (
    <span className="wordmark">{body}</span>
  );
}
