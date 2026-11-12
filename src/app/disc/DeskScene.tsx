// The desk: the whole screen when no stack is open. A disc drive comes down from the top edge, and the discs lie on
// the desk around it: yours on the left, the examples on the right. Every stack is a disc, and you play one by
// putting it in the drive: drag it onto the tray, or click it, or press Enter on it. The tray closes, the drive reads
// the disc, and the stack opens. Coming home, the drive opens and the disc slides back to its place.
// New discs come from the AI in the middle: you write on a chalk slate hanging from a branch (Slate.tsx), press Enter,
// the words fall into the burner under it (Burner.tsx), a blank disc spins while the AI writes it, and the finished
// disc flies onto your pile. Then you put it in the drive to play it.
//
// The order of events and the easings come from studying previouslyinstalled.com (docs/research/pi/recon.md). The
// pictures were generated for Stackyard (scripts/desk-photos.ts), the sounds are synthesized (sound.ts), and the code
// is ours.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { confirmAdult, isAdultConfirmed, runGeneration } from "../../ai/client";
import type { Stack } from "../../model/types";
import { coverageLine } from "../../validator/dryRun";
import { aiLine, unavailableText, useStatus } from "../aiStatus";
import { aiStep } from "../Capsule";
import { driveSound, primeDriveSounds, uiSound, type DriveSound } from "../sound";
import { busyTab, noteWhileAway, setTitle, tabTitle } from "../tab";
import { moodOf, type Mood } from "../../ai/mood";
import { MOOD_LIST, music, useMusic } from "../music";
import { MusicPlayer } from "../MusicPlayer";
import type { Workspace } from "../store";
import { DRIVE } from "./deskArt";
import { BurnPanel, burnProgress, type BurnState } from "./BurnPanel";
import { Feed, FEED_MS, type FeedShot } from "./Feed";
import { Branch, Slate } from "./Slate";
import { Burner, BURNER_DISC, BURNER_H, BURNER_SPINDLE, BURNER_W, type BurnerDisc, type BurnerPhase } from "./Burner";
import { DiscLabel, type LabelKind } from "./DiscLabel";
import type { DiscPhoto } from "./deskArt";

export interface DiscItem {
  key: string;
  kind: LabelKind;
  name: string;
  note?: string;
  stack?: Stack;
  tint?: string;
  photo?: DiscPhoto;
  /** one or two plain sentences: what it is */
  about: string;
  group: "yours" | "examples";
}

type Pt = [number, number];
interface Geo {
  W: number;
  H: number;
  cx: number;
  yours: Pt[];
  examples: Pt[];
  titles: { yours: Pt; examples: Pt };
  /** the player drive's centre line */
  drive: number;
  /** the branch picture (left edge, top, width) and the slate hanging from it (centre, top, width) */
  branch: { x: number; y: number; w: number };
  slate: { cx: number; top: number; w: number };
  /** the burner's top-left corner */
  burner: Pt;
  /** where the bin comes up while you hold one of your discs */
  bin: Pt;
  foot: number;
}

// ---- the drive, from the photograph's measurements ----
const PS = 0.42; // photo pixels to scene units
const DT = 240; // a disc in the tray, in scene units (the recess is 585 photo pixels across)
// a disc on the desk looks smaller: the tray stands higher, nearer the eye. Going in, it grows to the tray's size.
const D = 200;
const HOUSING_TOP = 96 - DRIVE.bezelBottom * PS; // the bezel's lower edge sits 96 units below the top of the desk
const TRAY_TOP = HOUSING_TOP + DRIVE.tray.top * PS;
const SPINDLE_Y = HOUSING_TOP + DRIVE.spindle.y * PS;
// shut: the whole tray, lip included, goes under the bezel, so a closed drive shows a clean front edge
const RETRACT = (DRIVE.tray.top + DRIVE.tray.height - DRIVE.bezelBottom) * PS + 4;
/** how much of the housing picture is the side rails below the bezel (they slide in with the tray) */
const RAILS = 1 - DRIVE.bezelBottom / DRIVE.housing.height;
const DRIVE_W = DRIVE.width * PS;
const TRAY_CENTER_X = ((DRIVE.trayLeft + DRIVE.trayRight) / 2) * PS;
const LIP_BOTTOM = TRAY_TOP + DRIVE.tray.height * PS;
const DROP = DT * 0.44;

// The wide desk has three columns that never overlap, and one row along the bottom:
//   left (25 to 470): the player drive coming down from the top edge, and your discs under it
//   middle (485 to 945): the AI, the main thing, in the middle like a chat box: a chalk slate hanging from a branch
//     that reaches in from the right edge, and the burner under it. Press Enter and the words fall into the burner.
//   right (955 to 1440): the examples, under the branch's leaves
//   bottom (from y 862): the music player on the left, the links on the right
// The desk is drawn for 1440 x 930 and stretched to fill the window: on a wider window the left column moves left,
// the right column right and the middle stays in the middle; the branch grows to keep reaching the right edge and the
// slate grows with the room it has. On a taller window the lower things move down. Nothing is left as a dark band.
const BASE_W = 1440;
const BASE_H = 930;
/** the widest and tallest the desk stretches to; past that it is scaled up whole (and letterboxed) */
const MAX_W = 2400;
const MAX_H = 1240;
function wideGeo(W: number, H: number): Geo {
  const dw = W - BASE_W, dh = H - BASE_H;
  const L = (x: number) => x + dw * 0.12; // the left column keeps a margin from the edge
  const C = (x: number) => x + dw * 0.5;
  const R = (x: number) => x + dw * 0.88;
  const foot = H - 60;
  const cx = C(715);
  // the branch reaches from just left of the slate to past the right edge, keeping its shape
  const bw = (W + 30 - cx) / 0.755;
  const bk = bw / 1000;
  const slateTop = 112 + 62 * (bk - 1) + dh * 0.18;
  const room = (foot - 14 - BURNER_H - 40 - slateTop) / 0.751;
  const sw = Math.round(Math.max(420, Math.min(462 + Math.max(0, dw) * 0.22, room, 640)));
  const burnerTop = slateTop + sw * 0.751 + 40;
  const exDy = 70 * (bk - 1) + dh * 0.45;
  const yDy = dh * 0.62;
  return {
    W,
    H,
    cx: W / 2,
    drive: L(240),
    yours: ([[105, 638], [240, 630], [375, 642], [118, 762], [252, 756], [384, 766]] as Pt[]).map(([x, y]): Pt => [L(x), y + yDy]),
    examples: ([[1062, 300], [1268, 292], [1070, 508], [1276, 500], [1058, 716], [1204, 708], [1340, 700]] as Pt[]).map(([x, y]): Pt => [R(x), y + exDy]),
    titles: { yours: [L(240), 508 + yDy * 0.9], examples: [R(1165), 196 + exDy] },
    branch: { x: cx - 245 * bk, y: -50 * bk, w: bw },
    slate: { cx, top: slateTop, w: sw },
    burner: [cx - BURNER_W / 2, burnerTop],
    bin: [L(310), foot + 29],
    foot,
  };
}
// on a phone everything stacks up: the drive, the slate on its branch, the burner, your discs, the examples
const NARROW: Geo = {
  W: 760,
  H: 2540,
  cx: 380,
  drive: 380,
  yours: [[150, 1640], [380, 1620], [610, 1640]],
  examples: [[140, 1960], [380, 1940], [620, 1960], [140, 2190], [380, 2170], [620, 2190], [380, 2420]],
  titles: { yours: [380, 1500], examples: [380, 1830] },
  branch: { x: -40, y: 430, w: 900 },
  slate: { cx: 380, top: 580, w: 700 },
  burner: [380 - BURNER_W / 2, 1140],
  bin: [380, 1830],
  foot: 0,
};

// made: a new disc is lifted off the burner's platter; fly: it travels to its place on your pile
type Phase = "seat" | "close" | "read" | "inside" | "out" | "back" | "made" | "fly";
const IN_TRAY: Phase[] = ["close", "read", "inside", "out"];
const LCD_STEP = ["WRITE", "FIX", "CHECK", "DRAW"];
const BURN_KEY = "burning";

function tiltOf(key: string): number {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 31) - 15) * 1.6;
}

// ---- the layout you made by dropping discs, kept in this browser ----
type Layout = Record<string, { p: Pt; z: number }>;
const LAYOUT_KEY = "stackyard:desk-layout.v1";
function readLayout(): Layout {
  try {
    const raw = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Layout = {};
    for (const [k, v] of Object.entries(raw as Record<string, { p?: unknown; z?: unknown }>)) {
      const p = v?.p;
      if (Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n)) && Number.isFinite(v.z)) out[k] = { p: [Number(p[0]), Number(p[1])], z: Number(v.z) };
    }
    return out;
  } catch {
    return {};
  }
}
function writeLayout(l: Layout): void {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(l));
  } catch {
    /* private mode: the layout lasts until the page closes */
  }
}

/** The last request for the composer that the desk has answered (the desk unmounts while a stack is open). */
let seenAsk = 0;

const IDEAS = ["A haunted lighthouse", "A spelling bee", "A bakery menu"];

export function DeskScene({ ws, items, onOpen, links }: { ws: Workspace; items: DiscItem[]; onOpen: (key: string) => void; links: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 1440, h: 844 });
  const narrow = room.w < 760;
  // the scale fits the drawn desk; then the desk widens or deepens to fill whatever is left of the window
  const S0 = Math.max(0.5, Math.min(room.w / BASE_W, room.h / BASE_H));
  const fitW = Math.round(Math.min(MAX_W, Math.max(BASE_W, room.w / S0)));
  const fitH = Math.round(Math.min(MAX_H, Math.max(BASE_H, room.h / S0)));
  const geo = useMemo(() => (narrow ? NARROW : wideGeo(fitW, fitH)), [narrow, fitW, fitH]);
  const S = narrow ? room.w / geo.W : Math.max(0.5, Math.min(room.w / geo.W, room.h / geo.H));

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const reduced = !ws.settings.effects;
  const snd = (n: DriveSound) => ws.settings.sound && driveSound(n);

  // where you left the discs: a disc dropped on the desk stays there (wide desk only; remembered on this device)
  const [placed, setPlaced] = useState<Layout>(readLayout);
  const pos = useMemo(() => {
    const m = new Map<string, Pt>();
    // Discs you dropped somewhere keep that place. The others take the free slots in order, and a slot that a dropped
    // disc covers is not free, so a new disc never lands hidden under one you moved there.
    const taken: Pt[] = narrow ? [] : Object.entries(placed).filter(([k]) => items.some((i) => i.key === k)).map(([, v]) => v.p);
    const put = (list: DiscItem[], slots: Pt[]) => {
      const free = slots.filter(([sx, sy]) => !taken.some(([tx, ty]) => Math.hypot(sx - tx, sy - ty) < D * 0.62));
      let n = 0;
      for (const it of list) {
        // a place you chose on a bigger window is kept inside this one
        const p = !narrow && placed[it.key]?.p;
        const own: Pt | false = p ? [Math.min(geo.W - D / 2, Math.max(D / 2, p[0])), Math.min(geo.foot - D / 2, Math.max(D / 2 + 40, p[1]))] : false;
        if (own) m.set(it.key, own);
        else if (n < free.length) m.set(it.key, free[n++]!);
        else if (n < slots.length) m.set(it.key, slots[n++ - free.length]!);
      }
    };
    put(items.filter((i) => i.group === "yours"), geo.yours);
    put(items.filter((i) => i.group === "examples"), geo.examples);
    return m;
  }, [items, geo, placed, narrow]);
  // the disc you dropped last lies on top: its rank among the dropped ones, above the ones still in their places
  const rank = useMemo(() => {
    const m = new Map<string, number>();
    if (!narrow) Object.entries(placed).sort((a, b) => a[1].z - b[1].z).forEach(([k], i) => m.set(k, 12 + i));
    return m;
  }, [placed, narrow]);
  const shown = items.filter((i) => pos.has(i.key));
  const nameOf = (k: string) => items.find((i) => i.key === k)?.name ?? "the disc";

  const [hover, setHover] = useState<string | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const [hot, setHot] = useState(false);
  const [run, setRun] = useState<{ key: string; phase: Phase } | null>(() => {
    const k = ws.ejectedDisc;
    return k && !reduced && items.some((i) => i.key === k) ? { key: k, phase: "inside" } : null;
  });
  const [hesitant, setHesitant] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** The drive opens and a disc rides out, then goes back to its place on the desk. */
  const ejectToDesk = (k: string) => {
    setHesitant(Math.random() < 0.16);
    setRun({ key: k, phase: "out" });
    snd("eject");
    later(980, () => setRun({ key: k, phase: "back" }));
    later(1560, () => setRun(null));
  };

  useEffect(() => {
    const k = ws.ejectedDisc;
    ws.ejectedDisc = null;
    if (run?.phase === "inside" && run.key === k) later(220, () => ejectToDesk(k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const insert = (key: string) => {
    // a finished or failed burn's panel doesn't stop you playing a disc: putting one in clears it
    if (run || burning || burner) return;
    if (burn) setBurn(null);
    setHover(null);
    // another disc going in lets the last one's music go; a disc with music of its own brings it back
    if (music.state.disc && music.state.disc !== key) music.release();
    if (ws.settings.sound && music.moodOf(key)) void music.forDisc(key);
    if (reduced) return onOpen(key);
    setHesitant(false);
    setRun({ key, phase: "seat" });
    later(430, () => snd("seat"));
    later(620, () => (setRun({ key, phase: "close" }), snd("close")));
    later(1540, () => setRun({ key, phase: "read" }));
    // the screen goes dark while the drive reads, and the stack opens behind it (DiscLoader); Escape cancels
    let load = 0;
    later(1980, () => {
      const it = items.find((i) => i.key === key);
      load = ws.beginLoading({ kind: it?.kind ?? "marker", name: it?.name ?? "the disc", note: it?.note, stack: it?.stack, tint: it?.tint, photo: it?.photo });
    });
    later(2380, () => (ws.loading?.id === load ? onOpen(key) : ejectToDesk(key)));
  };

  // ---- burning a new disc with the AI ----
  const status = useStatus();
  const mus = useMusic();
  const blocked = unavailableText(status);
  const [idea, setIdea] = useState(ws.aiDraft);
  // the mood of the music: guessed from the words as you type, unless you pick one yourself
  const [moodPick, setMoodPick] = useState<Mood | null>(null);
  const [withMusic, setWithMusic] = useState(() => {
    try {
      return localStorage.getItem("stackyard:burn-music") !== "off";
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("stackyard:burn-music", withMusic ? "on" : "off");
    } catch {
      /* ignore */
    }
  }, [withMusic]);
  const guessed = useMemo(() => moodOf(idea), [idea]);
  const mood = moodPick ?? guessed;
  // fetch the list for the mood shown, so pressing Burn starts the music at once
  useEffect(() => {
    if (!withMusic || idea.trim().length < 10) return;
    const t = setTimeout(() => music.warm(mood), 600);
    return () => clearTimeout(t);
  }, [mood, withMusic, idea]);
  const [adult, setAdult] = useState(isAdultConfirmed());
  const [burn, setBurn] = useState<BurnState | null>(null);
  /** what is on the burner's platter: a blank while it writes, the finished disc for a moment after */
  const [burner, setBurner] = useState<{ phase: BurnerPhase; key: string; leaving?: boolean } | null>(null);
  const burnerRef = useRef(burner);
  burnerRef.current = burner;
  /** which burn is current (each one counts up), and the one Stop was pressed for */
  const seq = useRef(0);
  const stoppedAt = useRef(-1);
  /** the burner lights up for a moment when a menu or link asks for a new disc */
  const [called, setCalled] = useState(false);
  /** your words on their way into the burner, for the second after you press Enter */
  const [feed, setFeed] = useState<FeedShot | null>(null);
  /** counts the tugs on the slate: one each time the words leave it */
  const [tug, setTug] = useState(0);
  const [now, setNow] = useState(0);
  const ctl = useRef<AbortController | null>(null);
  const burning = !!burn && !burn.error && !burn.done;
  useEffect(() => {
    if (!burning) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [burning]);
  useEffect(() => () => ctl.current?.abort(), []);
  // while burning: a turning disc in the tab, and the step and the percentage in its title
  useEffect(() => (burning ? busyTab() : undefined), [burning]);
  const burnPct = burning ? Math.round(burnProgress(burn!, now) * 100) : 0;
  useEffect(() => {
    if (burning) setTitle(tabTitle(`Burning a disc · ${burnPct}%`));
    else if (document.title.startsWith("Burning")) setTitle(tabTitle("Your desk"));
  }, [burning, burnPct]);

  const startBurn = async (text: string) => {
    const t = text.trim();
    if (t.length < 10 || burning || blocked || !adult) return;
    // a disc still on its way somewhere: Enter is kept and the burn starts the moment it lands
    if (run) return void setQueued(t);
    // a new burn takes over the burner: whatever the last one still had planned (a lift, a fade) is dropped
    const my = ++seq.current;
    const at = (ms: number, f: () => void) => later(ms, () => seq.current === my && f());
    confirmAdult();
    setHover(null);
    // the music starts with the click (browsers only allow sound after one), and follows the disc once it has a name
    const tune = moodPick ?? moodOf(t);
    if (withMusic && ws.settings.sound) void music.forDisc(BURN_KEY, tune);
    const t0 = Date.now();
    setBurn({ idea: t, stage: "Writing", t0, marks: [t0], pics: {} });
    setNow(t0);
    // your words pour off the paper into the burner; as they land, a blank disc drops onto the platter and spins
    const shot = reduced ? null : feedShot(t);
    setFeed(shot);
    if (shot) setTug((n) => n + 1);
    if (shot) at(FEED_MS + 420, () => setFeed(null));
    const d0 = shot ? FEED_MS - 140 : 0;
    setBurner({ phase: reduced ? "burn" : shot ? "feed" : "drop", key: BURN_KEY });
    if (!reduced) {
      at(d0, () => setBurner((b) => (b?.phase === "feed" ? { ...b, phase: "drop" } : b)));
      at(d0 + 340, () => burnerRef.current?.phase === "drop" && snd("seat"));
      at(d0 + 560, () => setBurner((b) => (b?.phase === "drop" ? { ...b, phase: "burn" } : b)));
    }
    ctl.current = new AbortController();
    const res = await runGeneration({
      mode: "create",
      text: t,
      signal: ctl.current.signal,
      onStage: (s) => {
        const { step } = aiStep(s);
        setBurn((b) => (b ? { ...b, stage: s, marks: b.marks[step] ? b.marks : Object.assign([...b.marks], { [step]: Date.now() }) } : b));
        ws.setAiStage(s);
      },
      onPlan: (stack, cards) => setBurn((b) => (b ? { ...b, plan: { stack, cards } } : b)),
      onPicture: (card, picture) => setBurn((b) => (b ? { ...b, pics: { ...b.pics, [card]: picture } } : b)),
    });
    ws.setAiStage("");
    // a newer burn already took the burner (Try again pressed quickly): this answer is no longer wanted
    if (seq.current !== my) return;
    if (!res.ok || res.kind !== "stack") {
      const msg = !res.ok ? (res.code === "cancelled" ? "" : res.message) : "The AI's answer was not a stack. Try again.";
      setBurn((b) => (msg && b ? { ...b, error: msg, end: Date.now() } : null));
      music.forget(BURN_KEY);
      if (msg) (ws.settings.sound && uiSound("error"), noteWhileAway(tabTitle("The disc didn't burn")));
      // the half-written disc slows down and is taken off the platter (Stop already started that)
      if (stoppedAt.current !== my) letGo(my, msg ? "fail" : "stop");
      return;
    }
    const key = ws.burnDisc(res.stack);
    if (key) {
      music.rename(BURN_KEY, key);
      // with music turned off for this burn, the disc still remembers its mood for the player
      if (!withMusic) music.remember(key, tune, undefined, true);
    }
    setMoodPick(null);
    setIdea("");
    if (ws.settings.sound) uiSound("done");
    noteWhileAway(tabTitle(`✓ ${res.stack.name} is ready`));
    setFeed(null);
    if (!key) return void (setBurn(null), setBurner(null), ws.openStack(res.stack, null));
    setBurn((b) => (b ? { ...b, plan: { stack: res.stack, cards: b.plan?.cards ?? [] }, end: Date.now(), done: { key, cards: res.stack.cards.length, pictures: res.pictures ?? 0, planned: res.planned ?? 0, pictureProblem: res.pictureProblem, checked: coverageLine(res.coverage) } } : b));
    if (reduced) return setBurner(null);
    // the disc wears its new label and slows down to rest at the angle it lies at on the desk; then the desk lifts
    // it off the platter and it flies to its place on your pile
    setBurner({ phase: "done", key });
    at(1550, () => {
      setBurner(null);
      setRun({ key, phase: "made" });
      snd("pick");
      at(40, () => setRun((r) => (r?.key === key ? { key, phase: "fly" } : r)));
      at(560, () => snd("land"));
      at(760, () => setRun((r) => (r?.key === key ? null : r)));
    });
  };
  /**
   * A stopped or failed burn: the disc slows down from where it was, waits a moment with the LCD saying why, and
   * is lifted away. Nothing is added to your discs. Before the blank has dropped in, the burner just goes quiet.
   */
  const letGo = (my: number, why: "stop" | "fail") => {
    const at = (ms: number, f: () => void) => later(ms, () => seq.current === my && f());
    setFeed(null);
    const cur = burnerRef.current;
    if (reduced || !cur || cur.phase === "feed") return setBurner(null);
    setBurner({ phase: why, key: BURN_KEY });
    at(1500, () => (setBurner((b) => (b ? { ...b, leaving: true } : b)), snd("pick")));
    at(2050, () => setBurner(null));
  };
  const [queued, setQueued] = useState<string | null>(null);
  useEffect(() => {
    if (run || !queued) return;
    const q = queued;
    setQueued(null);
    void startBurn(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, queued]);
  const stopBurn = () => {
    if (!burning || ctl.current?.signal.aborted) return;
    // while drawing, the stack is already written: stopping keeps it with the pictures that came back, and the
    // burner finishes the normal way. Before that, nothing is kept and the disc stops at once.
    if (aiStep(burn!.stage).step !== 3) (letGo(seq.current, "stop"), (stoppedAt.current = seq.current));
    ctl.current?.abort();
  };
  // Escape stops a burn, like the Stop button
  useEffect(() => {
    if (!burning) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=dialog]") && stopBurn();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burning, burn?.stage]);
  /** Where the words in the box are on screen, and where the burner's spindle is, for the pour (Feed.tsx). */
  function feedShot(text: string): FeedShot | null {
    const ta = document.getElementById("ds-idea") as HTMLTextAreaElement | null;
    const sc = inner.current;
    if (!ta || !sc || !ta.offsetWidth) return null;
    const r = ta.getBoundingClientRect();
    const cs = getComputedStyle(ta);
    const k = r.width / ta.offsetWidth;
    const px = (v: string) => (parseFloat(v) || 0) * k;
    const ir = sc.getBoundingClientRect();
    return {
      text,
      box: { left: r.left, top: r.top - ta.scrollTop * k, width: r.width, height: r.height + ta.scrollTop * k },
      font: px(cs.fontSize),
      family: cs.fontFamily,
      color: cs.color,
      lineHeight: px(cs.lineHeight),
      padX: px(cs.paddingLeft) + px(cs.borderLeftWidth),
      padY: px(cs.paddingTop) + px(cs.borderTopWidth),
      to: { x: ir.left + (geo.burner[0] + BURNER_SPINDLE.x) * S, y: ir.top + (geo.burner[1] + BURNER_SPINDLE.y) * S },
    };
  }
  // a menu, the dock or a link asked for a new stack: take its words, put the cursor in the box, and start if it said so
  const ask = ws.composeAsk;
  useEffect(() => {
    if (!ask || ask === seenAsk) return;
    seenAsk = ask;
    const draft = ws.aiDraft;
    const go = ws.aiAutostart;
    ws.aiDraft = "";
    ws.aiAutostart = false;
    if (burning) return;
    setCalled(true);
    later(1800, () => setCalled(false));
    if (draft) setIdea(draft);
    if (go && draft && isAdultConfirmed()) void startBurn(draft);
    else requestAnimationFrame(() => document.getElementById("ds-idea")?.focus());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);
  // "Put it in the drive" after a burn: waits for the new disc to finish coming out, then puts it in
  const [want, setWant] = useState<string | null>(null);
  useEffect(() => {
    if (!want || run || burn || burner) return;
    setWant(null);
    insert(want);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, run, burn, burner]);

  // ---- dragging a disc by hand ----
  const drag = useRef<{ key: string; el: HTMLElement; id: number; sx: number; sy: number; ox: number; oy: number; x: number; y: number; t: number; moved: boolean } | null>(null);
  const toScene = (e: { clientX: number; clientY: number }): Pt => {
    const r = inner.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / S, (e.clientY - r.top) / S];
  };
  const down = (key: string) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (run || burning || burner || e.button !== 0) return;
    const [px, py] = toScene(e);
    const [x, y] = pos.get(key)!;
    e.currentTarget.setPointerCapture(e.pointerId);
    primeDriveSounds();
    snd("pick");
    drag.current = { key, el: e.currentTarget, id: e.pointerId, sx: px, sy: py, ox: px - x, oy: py - y, x, y, t: performance.now(), moved: false };
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const [px, py] = toScene(e);
    if (!d.moved) {
      if (Math.hypot(px - d.sx, py - d.sy) < 6) return;
      d.moved = true;
      setHeld(d.key);
      setHover(null);
    }
    const x = px - d.ox;
    const y = py - d.oy;
    const t = performance.now();
    const dt = Math.max(8, t - d.t);
    const vx = ((x - d.x) / dt) * 16;
    const vy = ((y - d.y) / dt) * 16;
    Object.assign(d, { x, y, t });
    d.el.style.transform = `translate3d(${x - D / 2}px, ${y - D / 2}px, 0)`;
    d.el.style.setProperty("--ty", `${Math.max(-12, Math.min(12, vx * 1.2)).toFixed(1)}deg`);
    d.el.style.setProperty("--tx", `${Math.max(-12, Math.min(12, -vy * 1.2)).toFixed(1)}deg`);
    const near = Math.hypot(x - geo.drive, y - SPINDLE_Y) < DROP;
    if (near !== hot) setHot(near);
    const over = d.key.startsWith("y:") && (narrow ? Math.hypot(x - BIN[0], y - BIN[1]) < 120 : Math.abs(x - BIN[0]) < 240 && Math.abs(y - BIN[1]) < 110);
    if (over !== binHot) setBinHot(over);
  };
  // ---- deleting one of your discs: drop it in the bin (or press Delete on it); the toast offers Undo ----
  const [binHot, setBinHot] = useState(false);
  // wide: it takes the left of the bottom row while you hold a disc (the music steps aside); narrow: under your discs
  const BIN: Pt = geo.bin;
  const askDelete = (key: string) => {
    if (!key.startsWith("y:")) return;
    const name = nameOf(key);
    ws.confirm(`Delete "${name}"? You can undo it straight after.`, "Delete", () => {
      ws.removeFromLibrary(key.slice(2));
      music.forget(key);
      setPlaced((l) => {
        const { [key]: _gone, ...rest } = l;
        void _gone;
        writeLayout(rest);
        return rest;
      });
    });
  };
  const deleted = ws.deleted;
  useEffect(() => {
    if (!deleted) return;
    const t = setTimeout(() => ((ws.deleted = null), ws.emit()), 8000);
    return () => clearTimeout(t);
  }, [deleted, ws]);
  const release = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    d.el.style.removeProperty("--tx");
    d.el.style.removeProperty("--ty");
    const near = d.moved && Math.hypot(d.x - geo.drive, d.y - SPINDLE_Y) < DROP;
    setHeld(null);
    setHot(false);
    if (!d.moved || near) return insert(d.key);
    if (binHot) return (setBinHot(false), askDelete(d.key));
    // let go anywhere else: the disc falls where it is and stays there
    if (narrow) return;
    const r = D / 2 - 6;
    const p = clearOf(d.x, d.y, r);
    setPlaced((l) => {
      const z = Math.max(0, ...Object.values(l).map((v) => v.z)) + 1;
      const next = { ...l, [d.key]: { p, z } };
      writeLayout(next);
      return next;
    });
    d.el.classList.add("land");
    later(130, () => snd("land"));
    later(420, () => d.el.classList.remove("land"));
  };
  /**
   * Where a disc let go at (x, y) comes to rest: inside the desk, and never on the drive, under the paper insert or
   * on the line along the bottom, so nothing can get lost. A disc that would overlap one slides off its nearest side.
   */
  const clearOf = (x: number, y: number, r: number): Pt => {
    const keepOut = [
      { l: geo.drive - DRIVE_W / 2 - 8, t: 0, r: geo.drive + DRIVE_W / 2 + 8, b: LIP_BOTTOM + 60 },
      { l: geo.slate.cx - geo.slate.w / 2 - 10, t: 0, r: geo.slate.cx + geo.slate.w / 2 + 10, b: geo.slate.top + geo.slate.w * 0.76 },
      { l: geo.burner[0] - 6, t: geo.burner[1] - 6, r: geo.burner[0] + BURNER_W + 6, b: geo.burner[1] + BURNER_H + 6 },
      { l: 0, t: geo.foot - 24, r: geo.W, b: geo.H },
    ];
    const inside = (px: number, py: number): Pt => [Math.max(r, Math.min(geo.W - r, px)), Math.max(r + 40, Math.min(geo.H - r, py))];
    const hits = ([px, py]: Pt) => keepOut.some((k) => Math.hypot(px - Math.max(k.l, Math.min(px, k.r)), py - Math.max(k.t, Math.min(py, k.b))) < r);
    let p = inside(x, y);
    if (hits(p)) {
      const tries = keepOut.flatMap((k) => [inside(k.l - r - 2, p[1]), inside(k.r + r + 2, p[1]), inside(p[0], k.t - r - 2), inside(p[0], k.b + r + 2)]).filter((q) => !hits(q));
      tries.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
      p = tries[0] ?? p;
    }
    return [Math.round(p[0]), Math.round(p[1])];
  };
  const cancel = () => {
    const d = drag.current;
    drag.current = null;
    if (d) (d.el.style.removeProperty("--tx"), d.el.style.removeProperty("--ty"));
    setHeld(null);
    setHot(false);
    setBinHot(false);
  };

  // ---- what the drive and the help balloon show ----
  const phase = run?.phase;
  // while burning the tray stays open, so you can watch the disc spin and darken as it is written
  const trayShut = phase === "close" || phase === "read" || phase === "inside";
  const fresh = ws.freshDisc && pos.has(ws.freshDisc) && !(run?.key === ws.freshDisc && phase !== "back") ? ws.freshDisc : null;
  const hoverItem = hover ? items.find((i) => i.key === hover) : undefined;
  const burnt = burning ? burnProgress(burn!, now) : burner?.phase === "done" ? 1 : 0;
  // the burner's LCD: a word or two and a number, like the real ones
  const lcd = ((): string => {
    if (burner?.phase === "fail") return "ERROR";
    if (burner?.phase === "stop") return "STOPPED";
    if (burner?.phase === "done") return "DONE 100%";
    if (burner?.phase === "feed" || burner?.phase === "drop") return "LOADING";
    if (burning) {
      const { step } = aiStep(burn!.stage);
      const n = burn!.plan?.cards.length ?? 0;
      return step === 3 && n ? `DRAW ${Object.keys(burn!.pics).length}/${n}` : `${LCD_STEP[step]} ${Math.round(burnt * 100)}%`;
    }
    return idea.trim().length >= 10 && adult && !blocked ? "READY" : "NO DISC";
  })();
  const burnerDisc: BurnerDisc | undefined = !burner || burner.phase === "feed" ? undefined
    : burner.key === BURN_KEY ? { key: BURN_KEY, kind: "marker", name: "", photo: "gold" }
    : items.find((i) => i.key === burner.key);
  // while burning, the panel under the drive says everything; the balloon stays out of the way
  const say: ReactNode = burner?.phase === "stop" ? "Stopped. Nothing was burned, and your words are still in the box."
    : burn && !burn.done ? null
    : phase === "made" || phase === "fly" ? null
    : phase === "seat" || phase === "close" ? `Putting in ${nameOf(run!.key)}...`
    : phase === "read" ? `Reading ${nameOf(run!.key)}...`
    : phase === "inside" || phase === "out" || phase === "back" ? (run!.key === ws.freshDisc || fresh ? "Your new disc is ready. Put it in the drive to play it." : `${nameOf(run!.key)} is back on the desk.`)
    : held ? (hot ? "Let go to put it in." : "Drop it on the tray.")
    : hoverItem ? <><strong>{hoverItem.name}.</strong> {hoverItem.about}</>
    : fresh ? "Your new disc is ready. Put it in the drive to play it."
    : "Put a disc in the drive to play it. Drag it onto the tray, or click it.";

  const style = (it: DiscItem, i: number): CSSProperties => {
    const [sx, sy] = pos.get(it.key)!;
    const mine = run?.key === it.key;
    const [x, y] = mine && phase === "made" ? [geo.burner[0] + BURNER_SPINDLE.x, geo.burner[1] + BURNER_SPINDLE.y] : mine && phase !== "back" && phase !== "fly" ? [geo.drive, SPINDLE_Y] : [sx, sy];
    const css: CSSProperties & Record<string, string | number> = { "--r": `${tiltOf(it.key)}deg`, zIndex: held === it.key ? 300 : mine ? 40 : hover === it.key ? 38 : fresh === it.key || ws.freshDisc === it.key ? 36 : rank.get(it.key) ?? i + 1 };
    if (held !== it.key) css.transform = `translate3d(${x - D / 2}px, ${y - D / 2}px, 0)`;
    // a new disc leaves the burner at the platter's size and grows to the desk's on the way, above everything
    if (mine && (phase === "made" || phase === "fly")) (css["--s0"] = (BURNER_DISC / D).toFixed(3), (css.zIndex = 290));
    if ((mine && IN_TRAY.includes(phase!)) || (burning && it.key === ws.freshDisc) || burner?.key === it.key) css.visibility = "hidden";
    return css;
  };
  const cls = (it: DiscItem) =>
    ["ds-disc", held === it.key && "held", run?.key === it.key && phase === "seat" && "seat", run?.key === it.key && phase === "back" && "back", run?.key === it.key && phase === "made" && "made", run?.key === it.key && phase === "fly" && "fly", hover === it.key && !held && "lift", fresh === it.key && "fresh"].filter(Boolean).join(" ");
  const seated = run && IN_TRAY.includes(run.phase) ? items.find((i) => i.key === run.key) : undefined;

  const pile = (group: DiscItem["group"], title: string) => {
    const list = shown.filter((i) => i.group === group);
    const [tx, ty] = geo.titles[group];
    return (
      <>
        <h2 className="ds-title" style={{ left: tx, top: ty }}>{title}</h2>
        <ul className="ds-pile" aria-label={title}>
          {list.map((it, i) => (
            <li key={it.key}>
              <button
                className={cls(it)}
                style={style(it, i)}
                aria-label={it.key.startsWith("y:") ? `${it.name}. Put it in the drive. Delete removes it.` : `${it.name}. Put it in the drive.`}
                aria-describedby={`ds-about-${it.key}`}
                disabled={(!!run && run.key !== it.key) || burning}
                onPointerDown={down(it.key)}
                onPointerMove={move}
                onPointerUp={release}
                onPointerCancel={cancel}
                onLostPointerCapture={() => drag.current && cancel()}
                onClick={(e) => e.detail === 0 && insert(it.key)}
                onKeyDown={(e) => (e.key === "Delete" || e.key === "Backspace") && it.key.startsWith("y:") && (e.preventDefault(), askDelete(it.key))}
                onPointerEnter={(e) => e.pointerType === "mouse" && !drag.current && setHover(it.key)}
                onPointerLeave={() => setHover((h) => (h === it.key ? null : h))}
                onFocus={() => setHover(it.key)}
                onBlur={() => setHover((h) => (h === it.key ? null : h))}
              >
                <span className="ds-tilt">
                  <span className="ds-shadow" />
                  <DiscLabel kind={it.kind} name={it.name} note={it.note} stack={it.stack} tint={it.tint} photo={it.photo} />
                  <span className="ds-sheen" />
                </span>
              </button>
              <span className="sr-only" id={`ds-about-${it.key}`}>{it.about}</span>
            </li>
          ))}
        </ul>
      </>
    );
  };

  const ready = idea.trim().length >= 10 && adult && !blocked && !burning;
  // the composer, written in chalk on the slate: what you want, a line saying how to start it, and the music
  const composer = (
    <form className={`ds-chalk${feed ? " feeding" : ""}`} onSubmit={(e) => (e.preventDefault(), void startBurn(idea))}>
      <label className="ds-chalk-head" htmlFor="ds-idea">Burn a new disc</label>
      <textarea
        id="ds-idea"
        rows={3}
        value={idea}
        maxLength={2000}
        disabled={burning}
        spellCheck={false}
        placeholder="Describe a small app... a midnight kitchen where you click things to feed a hungry cat"
        onChange={(e) => setIdea(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), void startBurn(idea))}
      />
      <div className="ds-chalk-row">
        <span className={`ds-chalk-note${status?.practice ? " practice" : ""}`}>{blocked || (status?.practice ? "Practice AI: makes a test quiz" : ready ? <><kbd className="ds-kbd">Enter</kbd> burns it</> : idea.trim().length ? "A few more words..." : aiLine(status))}</span>
        {/* the music Burn will start: guessed from your words, yours to change or turn off */}
        <label className="ds-chalk-music" title={withMusic ? (moodPick ? "Music while it burns" : "Music while it burns, guessed from your words") : "No music while it burns"}>
          <span aria-hidden="true">♪</span>
          <select aria-label="Music while it burns" value={withMusic ? mood : "off"} onChange={(e) => (e.target.value === "off" ? setWithMusic(false) : (setWithMusic(true), setMoodPick(e.target.value as Mood), music.warm(e.target.value as Mood)))}>
            {MOOD_LIST.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            <option value="off">No music</option>
          </select>
        </label>
        <button className="ds-chalk-btn" type="submit" disabled={!ready} title={!adult ? "Tick the box first" : idea.trim().length < 10 ? "Write at least 10 characters" : undefined}>Burn it</button>
      </div>
      {!isAdultConfirmed() ? (
        <label className="ds-chalk-adult">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          <span>I'm 18 or older. The AI is for adults; everything else is for everyone.</span>
        </label>
      ) : (
        <div className="ds-chalk-ideas" role="group" aria-label="Ideas to try">
          <span>Try:</span>
          {IDEAS.map((t) => <button key={t} type="button" disabled={burning} onClick={() => (setIdea(t), document.getElementById("ds-idea")?.focus())}>{t}</button>)}
        </div>
      )}
    </form>
  );

  return (
    <div ref={box} className={`ds${narrow ? " narrow" : ""}`}>
      <div className="ds-stage" style={{ width: geo.W * S, height: geo.H * S }}>
        <div ref={inner} className="ds-inner" style={{ width: geo.W, height: geo.H, transform: `scale(${S})` }}>
          <div className="ds-glow" style={{ left: geo.drive }} aria-hidden="true" />
          <div className="ds-drive" style={{ left: geo.drive - TRAY_CENTER_X, width: DRIVE_W }} aria-hidden="true">
            <div className={`ds-tray${trayShut ? " shut" : ""}${phase === "out" && hesitant ? " hesitant" : ""}${hot ? " hot" : ""}`} style={{ top: TRAY_TOP, "--retract": `${-RETRACT}px` } as CSSProperties}>
              <img src={DRIVE.tray.src} alt="" draggable={false} />
              <span className="ds-ring" style={{ left: TRAY_CENTER_X, top: SPINDLE_Y - TRAY_TOP }} />
              {seated && (
                <span className="ds-seated" style={{ left: TRAY_CENTER_X - DT / 2, top: SPINDLE_Y - TRAY_TOP - DT / 2, "--r": `${tiltOf(seated.key)}deg` } as CSSProperties}>
                  <span className={`ds-tilt${phase === "read" ? " spin" : ""}`}>
                    <DiscLabel kind={seated.kind} name={seated.name} note={seated.note} stack={seated.stack} tint={seated.tint} photo={seated.photo} />
                  </span>
                </span>
              )}
            </div>
            <div className={`ds-housing${trayShut ? " shut" : ""}${phase === "out" && hesitant ? " hesitant" : ""}`} style={{ top: HOUSING_TOP, "--rails": `${(RAILS * 100).toFixed(2)}%` } as CSSProperties}>
              <img src={DRIVE.housing.src} alt="" draggable={false} />
              {/* the maker's name, printed on the bezel between the light and the eject button */}
              <span className="ds-brand" style={{ left: 452 * PS, top: (558 - DRIVE.housing.top) * PS }}>Stackyard</span>
              <i className={`ds-led${phase === "read" ? " reading" : phase === "close" || phase === "out" ? " busy" : ""}`} style={{ left: 205 * PS, top: (548 - DRIVE.housing.top) * PS }} />
            </div>
          </div>
          {say && !(burn?.done) && (
            <div className="ds-balloon" role="status" aria-live="polite" style={{ left: geo.drive, top: LIP_BOTTOM + 12 }}>
              {say}
            </div>
          )}
          <Burner
            left={geo.burner[0]}
            top={geo.burner[1]}
            phase={burner?.phase ?? null}
            leaving={burner?.leaving}
            rest={burner ? tiltOf(burner.key) : 0}
            still={reduced}
            disc={burnerDisc}
            burnt={burnt}
            lcd={lcd}
            ready={ready}
            called={called}
            onPress={() => !burning && document.getElementById("ds-idea")?.focus()}
          />
          {feed && <Feed shot={feed} />}
          <Branch at={geo.branch} />
          <Slate cx={geo.slate.cx} top={geo.slate.top} w={geo.slate.w} branch={geo.branch} tug={tug}>
            {burn && !feed ? (
              <BurnPanel
                b={burn}
                onStop={stopBurn}
                onRetry={() => void startBurn(burn.idea)}
                onAnother={() => (setIdea(burn.error ? burn.idea : ""), setBurn(null))}
                onPlay={() => {
                  setWant(burn.done?.key ?? null);
                  setBurn(null);
                }}
              />
            ) : (
              composer
            )}
          </Slate>
          {pile("yours", "Your discs")}
          {/* the bin rises out of the desk only while you hold one of your own discs */}
          <div className={`ds-bin${narrow ? "" : " wide"}${held?.startsWith("y:") ? " up" : ""}${binHot ? " hot" : ""}`} style={{ left: BIN[0], top: BIN[1] }} aria-hidden="true">
            <svg viewBox="0 0 64 64" width="64" height="64"><path d="M14 20h36l-3.5 34a4 4 0 0 1-4 3.6H21.5a4 4 0 0 1-4-3.6zM10 14h44M25 14l2-6h10l2 6M26 28v20M32 28v20M38 28v20" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{binHot ? "Let go to delete it" : narrow ? "Delete" : "Drop here to delete"}</span>
          </div>
          {deleted && (
            <div className="ds-undo" role="status" style={{ left: geo.cx, top: narrow ? geo.titles.yours[1] - 70 : geo.foot + 4 }}>
              Deleted "{deleted.name}".
              <button className="ds-undo-btn" data-sound="open" onClick={() => ws.undoDelete()}>Undo</button>
            </div>
          )}
          {pile("examples", "Examples")}
          {!narrow && (
            <div className={`ds-foot${held?.startsWith("y:") ? " holding" : ""}`} style={{ top: geo.foot, left: geo.bin[0] - 220, right: geo.W - geo.examples[6]![0] - 100 }}>
              {/* the left of the bottom row belongs to the music while there is some, and to the line about Stackyard otherwise */}
              <div className="ds-foot-left">{mus.disc && (mus.track || mus.note) ? <MusicPlayer docked /> : <p>Stacks you can read, change and keep. Every script is plain HyperTalk.</p>}</div>
              <span className="ds-links">{links}</span>
            </div>
          )}
        </div>
      </div>
      {narrow && (
        <div className="ds-foot-narrow">
          <p>Stacks you can read, change and keep. Every script is plain HyperTalk.</p>
          <span className="ds-links">{links}</span>
        </div>
      )}
    </div>
  );
}