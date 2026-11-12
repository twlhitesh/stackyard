// The loading screen after a disc goes in. The screen goes dark the way an old computer's does while it reads a disc,
// and the disc you put in spins in the middle: it speeds up ("Spinning up"), holds speed ("Reading the disc"), then
// slows to a stop once the stack is open behind the screen ("Opening <name>"), and the screen lifts off the stack.
// The phases and the thin moving bar follow docs/research/pi/recon.md; the code and the art are Stackyard's own.
// Escape or the cross puts the disc back on the desk.

import { useEffect, useRef, useState } from "react";
import { uiSound } from "../sound";
import { busyTab } from "../tab";
import type { Workspace } from "../store";
import { DiscLabel } from "./DiscLabel";

/** Speeds in degrees a second, times in milliseconds. */
const SPIN = { speed: 620, accel: 900, decel: 700 };
const READ_AT = 650; // "Spinning up" turns into "Reading the disc"
const MIN_SHOW = 1500; // the screen stays at least this long, so it never flickers
const LIFT_MS = 420;

export function DiscLoader({ ws }: { ws: Workspace }) {
  const l = ws.loading;
  const [shown, setShown] = useState(l);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (l) (setShown(l), setLeaving(false));
    else if (shown) {
      setLeaving(true);
      const t = setTimeout(() => (setShown(null), setLeaving(false)), LIFT_MS);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l?.id]);
  if (!shown) return null;
  return <Screen key={shown.id} ws={ws} id={shown.id} label={shown.label} at={shown.at} leaving={leaving} />;
}

function Screen({ ws, id, label, at, leaving }: { ws: Workspace; id: number; label: NonNullable<Workspace["loading"]>["label"]; at: number; leaving: boolean }) {
  const disc = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"spinup" | "reading" | "ready">("spinup");
  // the stack is open behind the screen: say so, slow the disc, then lift the screen
  const ready = !!ws.stack;

  // the tab icon turns too, so the reading shows from another tab
  useEffect(() => busyTab("#cfc6b8"), []);
  useEffect(() => {
    status.current?.focus({ preventScroll: true });
    const t = setTimeout(() => setPhase((p) => (p === "spinup" ? "reading" : p)), READ_AT);
    // a disc that cannot be opened (a broken file, say) never leaves the screen dark: the error shows instead
    const giveUp = setTimeout(() => ws.endLoading(id), 8000);
    return () => (clearTimeout(t), clearTimeout(giveUp));
  }, [id, ws]);

  useEffect(() => {
    if (!ready) return;
    const wait = Math.max(0, MIN_SHOW - (performance.now() - at));
    const a = setTimeout(() => setPhase("ready"), wait);
    const b = setTimeout(() => ws.endLoading(id), wait + SPIN.decel);
    return () => (clearTimeout(a), clearTimeout(b));
  }, [ready, at, id, ws]);

  // spin: speed up from rest, hold, and slow down to a stop once it is ready (driven by one CSS variable)
  const readyAt = useRef<number | null>(null);
  useEffect(() => {
    if (phase === "ready") readyAt.current = performance.now();
  }, [phase]);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) return;
    let raf = 0;
    let angle = 0;
    let last = performance.now();
    const t0 = last;
    let speedAtReady = SPIN.speed;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let v: number;
      if (readyAt.current === null) {
        const k = Math.min(1, (now - t0) / SPIN.accel);
        v = SPIN.speed * (1 - (1 - k) * (1 - k));
        speedAtReady = v;
      } else {
        const k = Math.min(1, (now - readyAt.current) / SPIN.decel);
        v = speedAtReady * (1 - k) * (1 - k);
      }
      angle = (angle + v * dt) % 360;
      disc.current?.style.setProperty("--a", `${angle.toFixed(2)}deg`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const cancel = () => {
    if (ws.settings.sound) uiSound("close");
    ws.endLoading(id);
    if (ws.stack) ws.goHome();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), cancel());
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const text = phase === "ready" ? `Opening ${label.name}…` : phase === "reading" ? "Reading the disc…" : "Spinning up…";
  return (
    <div className={`dl${leaving ? " leaving" : ""}`} data-phase={phase} aria-label={`Loading ${label.name}`}>
      <div className="dl-center">
        <div ref={disc} className="dl-disc" aria-hidden="true">
          <DiscLabel kind={label.kind} name={label.name} note={label.note} stack={label.stack} tint={label.tint} photo={label.photo} />
        </div>
        <div ref={status} className="dl-label" tabIndex={-1} role="status" aria-live="polite" aria-atomic="true">{text}</div>
        <div className="dl-meter" role="progressbar" aria-label={`Loading ${label.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={phase === "ready" ? 100 : undefined}>
          <span />
        </div>
      </div>
      <button className="dl-cancel" onClick={cancel} aria-label="Stop and take the disc out">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}
