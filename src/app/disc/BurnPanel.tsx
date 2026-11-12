// What you see while the AI burns a disc. It takes the composer's place on the desk and shows only real progress:
// the step the build is on (each with its own clock), then the actual cards as soon as the stack arrives, each
// picture filling in the moment the illustrator sends it back. Nothing here is a fake progress bar for its own sake:
// the bar follows the steps, and during drawing it counts pictures.

import { useEffect, useState } from "react";
import type { Picture, Stack } from "../../model/types";
import { aiStep } from "../Capsule";
import { PictureCanvas } from "../PictureCanvas";

export interface BurnState {
  idea: string;
  stage: string;
  t0: number;
  /** when each step started, by step number */
  marks: number[];
  plan?: { stack: Stack; cards: number[] };
  /** pictures by card id: undefined while drawing, null if it could not be drawn */
  pics: Record<number, Picture | null>;
  error?: string;
  end?: number;
  done?: { key: string | null; cards: number; pictures: number; planned: number; pictureProblem?: string; checked: string };
}

const STEPS = [
  { short: "Write", name: "Writing the stack", what: "The AI writes every card and every script in HyperTalk. This takes about half a minute." },
  { short: "Fix", name: "Fixing what the checker found", what: "Stackyard's checker sent problems back, and the AI is fixing them." },
  { short: "Check", name: "Pressing every button", what: "Stackyard runs each script to make sure it works." },
  { short: "Draw", name: "Drawing the pictures", what: "Each card is drawn in ink, then turned into 1-bit dots." },
];

/** How far along the burn is, from 0 to 1. Used for the bar and for the burned ring on the disc. */
export function burnProgress(b: BurnState, now: number): number {
  const { step } = aiStep(b.stage);
  if (b.done) return 1;
  const secs = (now - (b.marks[step] ?? b.t0)) / 1000;
  const ease = (span: number) => 1 - Math.exp(-secs / span);
  if (step === 0) return 0.06 + 0.5 * ease(22);
  if (step === 1) return 0.56 + 0.06 * ease(20);
  if (step === 2) return 0.62;
  const total = b.plan?.cards.length ?? 0;
  const got = Object.keys(b.pics).length;
  return total ? 0.64 + 0.34 * (got / total) : 0.95;
}

export function BurnPanel({ b, onStop, onRetry, onPlay, onAnother }: { b: BurnState; onStop: () => void; onRetry: () => void; onPlay: () => void; onAnother: () => void }) {
  const [now, setNow] = useState(Date.now());
  const live = !b.error && !b.done;
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [live]);
  const { step, attempt } = aiStep(b.stage);
  const secs = Math.max(0, Math.floor(((live ? now : (b.end ?? now)) - b.t0) / 1000));
  const pct = Math.round(burnProgress(b, now) * 100);
  // the fixing step only shows when it happened
  const steps = STEPS.map((s, i) => ({ ...s, i })).filter((s) => s.i !== 1 || step === 1 || b.marks[1]);
  const all = b.plan?.stack.cards ?? [];
  const cards = b.plan ? all.slice(0, 5) : undefined;
  const more = all.length - 5;
  const wanted = new Set(b.plan?.cards ?? []);

  return (
    <section className={`bp${b.error ? " failed" : ""}${b.done ? " done" : ""}`} aria-label="Burning a disc">
      <header className="bp-head">
        <div>
          <span className="bp-eyebrow">{b.error ? "The disc didn't burn" : b.done ? "Burned" : "Burning a new disc"}</span>
          <h2 className="bp-title">{b.plan?.stack.name ?? b.idea}</h2>
        </div>
        <span className="bp-clock" aria-label={`${secs} seconds`}>{secs}s</span>
      </header>

      <div className="bp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="How far the burn is">
        <span style={{ width: `${pct}%` }} />
      </div>

      {!b.done && !b.error && (
        <>
          <ol className="bp-steps">
            {steps.map((s) => {
              const state = s.i < step || (s.i === 1 && step > 1) ? "done" : s.i === step ? "on" : "todo";
              const started = b.marks[s.i];
              const next = steps.find((x) => x.i > s.i && b.marks[x.i]);
              const took = started && state !== "todo" ? Math.max(0, Math.round(((state === "on" ? now : (next ? b.marks[next.i]! : now)) - started) / 1000)) : null;
              return (
                <li key={s.i} className={state} aria-current={state === "on" ? "step" : undefined}>
                  <i aria-hidden="true" />
                  {s.short}
                  {took !== null && <b>{took}s</b>}
                </li>
              );
            })}
          </ol>
          <p className="bp-now" aria-live="polite">
            <span className="bp-shimmer">{STEPS[step]!.name}{step === 3 && b.plan ? `: ${Object.keys(b.pics).length} of ${b.plan.cards.length}` : step === 1 && attempt ? ` (attempt ${attempt} of 3)` : ""}</span>
            <span className="bp-quiet">{STEPS[step]!.what}</span>
          </p>
        </>
      )}

      {b.error && (
        <div className="bp-error" role="alert">
          <p>{b.error}</p>
          <p className="bp-quiet">Nothing was lost. Your description is still here.</p>
        </div>
      )}

      {b.done && (
        <p className="bp-summary" role="status">
          {b.done.cards} cards{b.done.planned ? `, ${b.done.pictures} of ${b.done.planned} pictures` : ""}. {b.done.checked}
          {b.done.pictureProblem && b.done.pictures < b.done.planned ? ` ${b.done.pictureProblem}` : ""}
        </p>
      )}

      {!b.error && (
        <ul className="bp-cards" aria-label={cards ? "The cards on this disc" : "Cards on their way"}>
          {(cards ?? Array.from({ length: 5 }, () => null)).map((c, i) => {
            const pic = c ? (b.pics[c.id] ?? c.picture) : undefined;
            const waiting = c ? wanted.has(c.id) && !(c.id in b.pics) : true;
            return (
              <li key={c?.id ?? `s${i}`} className={`bp-card${waiting ? " wait" : ""}${pic ? " drawn" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
                <span className="bp-card-face">{pic ? <PictureCanvas picture={pic} /> : c && !waiting ? <span className="bp-card-plain">{c.name}</span> : null}{i === 4 && more > 0 && <span className="bp-more">+{more} more</span>}</span>
                <span className="bp-card-name">{c ? c.name : " "}</span>
              </li>
            );
          })}
        </ul>
      )}

      <div className="bp-actions">
        {/* while drawing, the stack is already written: stopping keeps it with the pictures drawn so far */}
        {live && <button className="push" onClick={onStop} title="Esc">{step === 3 ? "Stop drawing, keep the disc" : "Stop"}</button>}
        {b.error && <><button className="push default" onClick={onRetry}>Try again</button><button className="push" onClick={onAnother}>Change the description</button></>}
        {b.done && <>{b.done.key && <button className="push default" onClick={onPlay}>Put it in the drive</button>}<button className="push" onClick={onAnother}>Burn another</button></>}
      </div>
    </section>
  );
}
