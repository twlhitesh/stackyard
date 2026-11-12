// The status notch (Requirement 35): the dark middle of the top bar, built on the Notch engine (Notch.tsx).
//
// Idle it names the stack and the card. Pull it down, hold it, or click it and it opens into a card deck.
// It also shows what is happening right now: an AI build with its steps and a timer, a running script with a
// timer and Stop, a sound with a live level meter, a find, an undo, a finished build, or an error.
// Two things at once (a build and a running script, say) show as the main shape plus a small bubble beside it.
// Anything urgent wins over the deck: an open deck closes itself.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Mark } from "./Brand";
import { Notch, type Satellite, type Tone } from "./Notch";
import { Icon, Pip, type Mood } from "./Sprite";
import type { Notice, Workspace } from "./store";
import { minimizedTitles, useDockEntries } from "./dockStore";
import { useMusic } from "./music";
import { MusicPlayer } from "./MusicPlayer";

type Kind = "idle" | "notice" | "busy" | "ai" | "warn";
interface View { kind: Kind; tone: Tone; mood: Mood; icon?: "note" | "check" | "bang" | "moon"; meter?: boolean; title: string; detail?: string; live: string; stop?: boolean; celebrate?: boolean }

const NOTICE_ICON: Partial<Record<Notice["kind"], View["icon"]>> = { sound: "note", find: "check", undo: "check", saved: "check", built: "check", error: "bang", mode: "moon" };
const STEPS = ["Write", "Fix", "Check", "Draw"] as const;
const DOT_WINDOW = 16;

/** Which of the four build steps an AI stage message belongs to, and the retry number if it is one. */
export function aiStep(stage: string): { step: number; attempt: number | null } {
  if (/^Drawing/.test(stage)) return { step: 3, attempt: null };
  const m = /attempt (\d+) of (\d+)/.exec(stage);
  if (m || /^The checker found/.test(stage)) return { step: 1, attempt: m ? Number(m[1]) : null };
  if (/^Checking/.test(stage)) return { step: 2, attempt: null };
  return { step: 0, attempt: null };
}

function aiView(ws: Workspace): View | null {
  // while the AI window is open it shows the build itself, so the capsule only steps in once that window is minimized or closed
  if (ws.panels.ai && !minimizedTitles().some((x) => /with AI$/.test(x))) return null;
  return ws.aiStage ? { kind: "ai", tone: "ai", mood: "think", title: "The AI is building", detail: ws.aiStage, live: ws.aiStage } : null;
}
function busyView(ws: Workspace): View | null {
  return ws.busy ? { kind: "busy", tone: "busy", mood: "think", title: "Running a script", live: "A script is running.", stop: true } : null;
}
function noticeView(ws: Workspace): View | null {
  const n = ws.notice;
  if (!n) return null;
  const tone: Tone = n.kind === "error" ? "bad" : n.kind === "find" && n.text === "Not found" ? "bad" : n.kind === "card" ? "calm" : "good";
  const title = n.kind === "sound" ? `Playing "${n.text}"` : n.text;
  return { kind: "notice", tone, mood: n.kind === "error" ? "oops" : "happy", icon: NOTICE_ICON[n.kind], meter: n.kind === "sound", title, live: n.kind === "card" || n.kind === "sound" ? "" : title, celebrate: n.kind === "built" };
}

/** What the notch shows, in order of how much it matters. The first is the main shape, the second the bubble. */
export function activities(ws: Workspace): View[] {
  const out: View[] = [];
  const ai = aiView(ws), busy = busyView(ws), notice = noticeView(ws);
  if (ai) out.push(ai);
  if (busy) out.push(busy);
  if (notice) out.push(notice);
  if (ws.saved === "unsaved-memory") out.push({ kind: "warn", tone: "bad", mood: "oops", icon: "bang", title: "Not saved in this browser", detail: "Export it to keep it", live: "This stack is not being saved. Export it to keep it." });
  if (out.length) return out;
  if (!ws.stack) return [{ kind: "idle", tone: "calm", mood: "sleep", title: "Stackyard", live: "" }];
  const i = ws.stack.cards.findIndex((c) => c.id === ws.cardId);
  const where = `${i + 1} / ${ws.stack.cards.length}`;
  return [{ kind: "idle", tone: "calm", mood: ws.mode === "author" ? "wave" : "happy", title: ws.stack.name, detail: `${where}${ws.mode === "author" ? "  Author" : ""}`, live: "" }];
}

/** Whole seconds since `active` last became true. */
function useElapsed(active: boolean): number {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t0 = performance.now();
    setS(0);
    const id = setInterval(() => setS(Math.floor((performance.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, [active]);
  return s;
}

function Sparks() {
  return (
    <span className="capsule-sparks" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => <span key={i} style={{ ["--a" as string]: `${i * 36}deg`, ["--d" as string]: `${28 + (i % 3) * 10}px` }} />)}
    </span>
  );
}

/** Four bars that move like a level meter while a sound plays. */
function Meter() {
  return (
    <span className="eq" aria-hidden="true">
      <i /><i /><i /><i />
    </span>
  );
}

function Deck({ ws, close, withMusic }: { ws: Workspace; close: () => void; withMusic: boolean }) {
  const stack = ws.stack!;
  const n = stack.cards.length;
  const at = Math.max(0, stack.cards.findIndex((c) => c.id === ws.cardId));
  const start = n <= DOT_WINDOW ? 0 : Math.min(Math.max(0, at - DOT_WINDOW / 2), n - DOT_WINDOW);
  const dots = stack.cards.slice(start, start + DOT_WINDOW);
  return (
    <div className="deck" role="group" aria-label="Card controls">
      <div className="deck-row">
        <button className="deck-btn" onClick={() => void ws.goRelative("prev")} aria-label="Previous card">‹</button>
        <span className="deck-where">
          <strong>{stack.name}</strong>
          <span>Card {at + 1} of {n}</span>
        </span>
        <button className="deck-btn" onClick={() => void ws.goRelative("next")} aria-label="Next card">›</button>
        <span className="deck-sep" />
        <button className="deck-chip" onClick={() => (close(), ws.goHome())}>Eject</button>
        <button className="deck-chip" onClick={() => ((ws.panels.cards = true), ws.emit())}>Cards</button>
        <button className="deck-chip" aria-pressed={ws.mode === "author"} onClick={() => ((ws.mode = ws.mode === "author" ? "browse" : "author"), (ws.selection = null), ws.emit())}>Author</button>
      </div>
      <div className="deck-dots" role="group" aria-label="Jump to a card">
        {dots.map((c, i) => (
          <button key={c.id} className={c.id === ws.cardId ? "on" : ""} aria-label={`Go to card ${start + i + 1}`} aria-current={c.id === ws.cardId ? "true" : undefined} onClick={() => ws.goToCard(c.id)} />
        ))}
      </div>
      {/* the disc's music lives in the notch while a stack is open: open the notch to see and change it */}
      {withMusic && <div className="deck-music"><MusicPlayer notch /></div>}
    </div>
  );
}

function AiTimeline({ stage, seconds }: { stage: string; seconds: number }) {
  const { step, attempt } = aiStep(stage);
  const pct = [14, 42, 66, 90][step]!;
  return (
    <div className="ai-live">
      <ol className="ai-steps" aria-label="Build steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? "done" : i === step ? "on" : ""} aria-current={i === step ? "step" : undefined}>
            <span className="ai-dot" />
            {s}
            {i === 1 && attempt ? <em>{attempt}/3</em> : null}
          </li>
        ))}
        <li className="ai-clock" aria-label={`${seconds} seconds`}>{seconds}s</li>
      </ol>
      <span className="capsule-progress" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
    </div>
  );
}

export function Capsule({ ws }: { ws: Workspace }) {
  useDockEntries();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = activities(ws);
  const v = list[0]!;
  const second = list[1];
  const aiSeconds = useElapsed(v.kind === "ai");
  const busySeconds = useElapsed(v.kind === "busy" || second?.kind === "busy");
  const canOpen = !!ws.stack && v.kind === "idle";
  const mus = useMusic();
  const hasMusic = !!ws.stack && !!mus.disc && !!(mus.track || mus.note);

  useEffect(() => {
    if (!ws.stack || v.kind !== "idle") setOpen(false);
  }, [ws.stack, v.kind]);

  // announce a change of mode, once
  const lastMode = useRef(ws.mode);
  useEffect(() => {
    if (lastMode.current !== ws.mode && ws.stack) ws.flash("mode", ws.mode === "author" ? "Author mode: drag, add and edit" : "Browse mode: click and play", 1800);
    lastMode.current = ws.mode;
  }, [ws, ws.mode]);

  // outside click and Escape close the deck
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !ws.dialog) {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open, ws]);

  // a short buzz on phones when a build finishes or something goes wrong
  const lastCelebrate = useRef(false);
  useEffect(() => {
    if ((v.celebrate && !lastCelebrate.current) || v.tone === "bad") navigator.vibrate?.(v.tone === "bad" ? [20, 40, 20] : 30);
    lastCelebrate.current = !!v.celebrate;
  }, [v.celebrate, v.tone]);

  const saveDot = ws.stack && v.kind === "idle" ? <span className={`save-dot ${ws.saved}`} title={ws.saved === "saved" ? "Saved" : "Saving"} aria-label={ws.saved === "saved" ? "Saved" : "Saving"} role="img" /> : null;
  const lead: ReactNode = !ws.stack && v.kind === "idle" ? <Mark size={18} /> : v.meter ? <Meter /> : v.icon ? <Icon name={v.icon} scale={2} /> : <Pip mood={v.mood} scale={v.kind === "ai" ? 2 : 1.5} />;

  let inner: ReactNode;
  if (v.kind === "ai") {
    inner = (
      <>
        <div className="ai-head">
          {lead}
          <span className="capsule-text">
            <span className="capsule-title">{v.title}</span>
            <span className="capsule-detail">{v.detail}</span>
          </span>
        </div>
        <AiTimeline stage={ws.aiStage} seconds={aiSeconds} />
      </>
    );
  } else {
    inner = (
      <>
        {lead}
        <span className="capsule-text">
          <span className="capsule-title">{v.title}</span>
          {v.kind === "busy" ? <span className="capsule-detail">{busySeconds}s · Ctrl+. stops it</span> : v.detail ? <span className="capsule-detail">{v.detail}</span> : null}
        </span>
        {saveDot}
        {v.stop && <button className="capsule-stop" onClick={() => ws.stop()}>Stop</button>}
      </>
    );
  }

  const body = canOpen ? (
    <button ref={trigger} className="capsule-face" onClick={() => setOpen(true)} aria-expanded={open} aria-label={`${v.title}, card ${v.detail}. Open card controls`}>
      {inner}
    </button>
  ) : (
    <div className={`capsule-face${v.kind === "ai" ? " ai" : ""}`}>{inner}</div>
  );

  // the second activity, as a bubble beside the main shape
  let satellite: Satellite | null = null;
  // with nothing else to show beside the notch, a small turning disc says music is playing (open the notch for it)
  if (!second && hasMusic && !open) satellite = { key: "music", w: 40, tone: "calm", children: <span className={`sat-disc${mus.playing ? " on" : ""}`} aria-hidden="true" /> };
  if (second) {
    satellite = {
      key: second.kind,
      w: second.kind === "busy" ? 78 : 48,
      tone: second.tone,
      children:
        second.kind === "busy" ? (
          <>
            <Pip mood="think" scale={1.25} />
            <span className="sat-text">{busySeconds}s</span>
          </>
        ) : second.icon ? (
          <Icon name={second.icon} scale={1.5} />
        ) : (
          <Pip mood={second.mood} scale={1.25} />
        ),
    };
  }

  return (
    <Notch
      rootRef={root}
      kind={open ? "deck" : v.kind}
      tone={v.tone}
      contentKey={`${v.kind}|${v.title}|${v.kind === "ai" ? "" : v.detail}`}
      live={v.live}
      open={open}
      onOpenChange={canOpen ? setOpen : undefined}
      expanded={ws.stack && canOpen ? <Deck ws={ws} close={() => setOpen(false)} withMusic={hasMusic} /> : undefined}
      satellite={satellite}
      overlay={v.celebrate ? <Sparks /> : undefined}
    >
      {body}
    </Notch>
  );
}
