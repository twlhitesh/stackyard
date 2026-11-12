import { useEffect, useRef, useState } from "react";
import { aiStep } from "./Capsule";
import { BurnDisc } from "./disc/Disc";

/** How much of the disc is written at each step: a share that grows with time inside a step and never goes back. */
function burntAt(step: number, secs: number): number {
  if (step === 0) return 0.04 + 0.5 * (1 - Math.exp(-secs / 18)); // writing the cards: most of a minute
  if (step === 1) return 0.6;
  if (step === 2) return 0.72;
  return Math.min(0.97, 0.8 + secs * 0.004);
}

/**
 * What a build looks like while it runs: a blank disc in the burner, spinning, with the written part growing darker
 * from the hub outward and a laser ring at its edge. Under it the current step in shimmering text and the four steps.
 * With reduced motion the disc holds still and only the written ring moves on.
 */
export function BuildSkeleton({ stage }: { stage: string }) {
  const { step, attempt } = aiStep(stage);
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  const most = useRef(0);
  most.current = Math.max(most.current, burntAt(step, secs));

  return (
    <div className="skel" role="status" aria-live="polite" aria-label={`Burning your disc. ${stage}`}>
      <div className="skel-burner" aria-hidden="true">
        <BurnDisc burnt={most.current} />
        <span className="skel-sheen" />
      </div>
      <p className="skel-eyebrow">Burning your disc</p>
      <p className="skel-stage"><span className="shimmer-text">{stage}</span></p>
      <ol className="skel-steps" aria-label="Build steps">
        {["Write", "Fix", "Check", "Draw"].map((s, i) => (<li key={s} className={i < step ? "done" : i === step ? "on" : ""}>{s}{i === 1 && attempt ? ` ${attempt}/3` : ""}</li>))}
        <li className="clock">{secs}s</li>
      </ol>
    </div>
  );
}
