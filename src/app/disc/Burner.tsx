// The second machine on the desk: a top-loading CD burner, where the AI makes new discs. The drive at the top plays
// discs; this one only writes them. When you press Enter, your words pour into it, a blank disc drops onto the
// platter and spins while the AI works, darkening from the hub outward as it is written. The little LCD shows the
// step and how far along it is, and the light is red while the laser is on. When it is done, stopped or failed, the
// disc slows down the way a real one does (from the angle it was at, never with a jump), and then the desk lifts it
// out: onto your pile when it is done, away when it was stopped or failed.
// The photograph was generated for Stackyard (scripts/desk-photos.ts) and cut out by scripts/burner-cut.mjs.

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { BURNER } from "./burnerArt";
import { DiscLabel, type LabelKind } from "./DiscLabel";
import type { DiscPhoto } from "./deskArt";
import type { Stack } from "../../model/types";

/** feed: your words are pouring in; drop: a blank falls onto the platter; burn: it spins and is written;
 * done, stop, fail: it slows down and waits to be lifted out */
export type BurnerPhase = "feed" | "drop" | "burn" | "done" | "stop" | "fail";

export interface BurnerDisc {
  key: string;
  kind: LabelKind;
  name: string;
  note?: string;
  stack?: Stack;
  tint?: string;
  photo?: DiscPhoto;
}

/** The burner's height in scene units; everything else follows from the photograph. */
export const BURNER_H = 298;
export const BURNER_SCALE = BURNER_H / BURNER.height;
export const BURNER_W = Math.round(BURNER.width * BURNER_SCALE);
/** a disc on the platter: a little smaller than the platter, so its black rim shows round it */
export const BURNER_DISC = Math.round(BURNER.platter * 2 * BURNER_SCALE * 0.94);
/** where a disc on the platter has its centre, from the burner's top-left corner */
export const BURNER_SPINDLE = { x: BURNER.spindle.x * BURNER_SCALE, y: BURNER.spindle.y * BURNER_SCALE };

/** one turn while writing, in ms (the player's drive reads faster) */
const TURN = 420;

export function Burner({ left, top, phase, leaving, rest, disc, burnt, lcd, ready, called, still, onPress }: {
  left: number;
  top: number;
  phase: BurnerPhase | null;
  /** the angle the disc will lie at on the desk: a finished disc comes to rest at it, so lifting it off doesn't jump */
  rest: number;
  /** the stopped or failed disc is being taken off the platter */
  leaving?: boolean;
  disc?: BurnerDisc;
  /** how much of the disc is written, from 0 to 1 */
  burnt: number;
  /** the few characters the LCD shows */
  lcd: string;
  /** the composer has enough words to burn */
  ready: boolean;
  /** an AI menu or link just asked for a new disc: the burner lights up to say "here" */
  called: boolean;
  /** reduced motion: no spinning */
  still: boolean;
  onPress: () => void;
}) {
  const k = BURNER_SCALE;
  const led = phase === "burn" ? "burning" : phase === "done" ? "done" : phase === "fail" ? "fail" : phase === "stop" ? "stopped" : phase === "feed" || phase === "drop" || ready ? "ready" : "";
  const busy = phase === "feed" || phase === "drop" || phase === "burn";
  const tilt = useRef<HTMLSpanElement>(null);
  const spin = useRef<Animation | null>(null);
  const restRef = useRef(rest);
  restRef.current = rest;
  const spinning = phase === "burn";
  // the spin runs in script, not in a style rule, so that stopping can start from the exact angle the disc is at
  useLayoutEffect(() => {
    const el = tilt.current;
    if (still || !el) return;
    if (spinning) {
      if (spin.current && (spin.current.effect as KeyframeEffect | null)?.target !== el) (spin.current.cancel(), (spin.current = null));
      if (!spin.current) spin.current = el.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: TURN, iterations: Infinity, easing: "linear" });
      return;
    }
    const s = spin.current;
    if (!s) return;
    spin.current = null;
    const t = Number(s.currentTime ?? 0);
    const from = ((t % TURN) / TURN) * 360;
    s.cancel();
    // a turn and a bit to stop, slowing all the way (the curve's first slope is about the writing speed), and
    // ending exactly at the resting angle
    const to = from + 360 + ((((restRef.current - from) % 360) + 360) % 360);
    el.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], { duration: 1500, easing: "cubic-bezier(0.18, 0.62, 0.32, 1)", fill: "forwards" });
  }, [spinning, still, !!disc]);
  useLayoutEffect(() => () => spin.current?.cancel(), []);

  return (
    <div className={`ds-burner${busy ? " busy" : ""}${called ? " called" : ""}${phase ? ` ${phase}` : ""}`} style={{ left, top, width: BURNER_W, height: BURNER_H }}>
      <span className="ds-burner-glow" aria-hidden="true" />
      <button
        type="button"
        className="ds-burner-body"
        aria-label={busy ? `The burner is writing a disc: ${lcd.toLowerCase()}` : "The burner. Describe a stack in the box beside it, and the AI burns it onto a blank disc."}
        data-sound="none"
        onClick={onPress}
      >
        <img src={BURNER.src} alt="" draggable={false} />
      </button>
      {/* printed along the top edge, above the well */}
      <span className="ds-brand ds-burner-brand" style={{ left: BURNER_W / 2, top: 11 }} aria-hidden="true">Stackyard burner</span>
      {/* where your words land: the platter glows from the spindle out, like a laser warming up */}
      <span className="ds-burner-ignite" style={{ left: BURNER_SPINDLE.x, top: BURNER_SPINDLE.y, width: BURNER_DISC + 24, height: BURNER_DISC + 24 }} aria-hidden="true" />
      {disc && (
        <span
          className={`ds-burner-disc${phase === "drop" ? " drop" : ""}${leaving ? " away" : ""}`}
          style={{ left: BURNER_SPINDLE.x - BURNER_DISC / 2, top: BURNER_SPINDLE.y - BURNER_DISC / 2, width: BURNER_DISC, height: BURNER_DISC }}
          aria-hidden="true"
        >
          <span ref={tilt} className="ds-tilt" style={{ "--r": "0deg" } as CSSProperties}>
            <DiscLabel kind={disc.kind} name={disc.name} note={disc.note} stack={disc.stack} tint={disc.tint} photo={disc.photo} />
            {phase !== "done" && phase !== "drop" && <span className="ds-burnmark" style={{ "--b": `${(38 + 56 * burnt).toFixed(1)}%` } as CSSProperties} />}
          </span>
        </span>
      )}
      <span className={`ds-lcd${phase ? " lit" : ""}`} style={{ left: BURNER.lcd.x * k, top: BURNER.lcd.y * k, width: BURNER.lcd.w * k, height: BURNER.lcd.h * k }} aria-hidden="true">{lcd}</span>
      <i className={`ds-burner-led ${led}`} style={{ left: BURNER.led.x * k, top: BURNER.led.y * k }} aria-hidden="true" />
    </div>
  );
}
