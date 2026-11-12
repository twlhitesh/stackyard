// Pip's walkthrough for a first visit: the desk first, then a real stack, one control at a time. A spotlight sits on
// the real thing, only the lit-up thing can be clicked, and a step that asks you to do something moves on by itself
// once you have done it (every such step also has "Do it for me" and Next). It ends at the guided tour, which teaches
// scripting; this teaches the screen. Shown once per browser; "Show me around" on the desk brings it back.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pip, type Mood } from "./Sprite";
import type { Workspace, WsEvent } from "./store";

const KEY = "stackyard:welcomed";

export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true; // no storage: don't nag on every visit
  }
}
function remember(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* it will simply show again */
  }
}

type Screen = "desk" | "stack" | "any";

interface Step {
  screen: Screen;
  /** what to light up; none for the opening and closing words */
  target?: string;
  mood: Mood;
  title: string;
  text: string[];
  /** what to do now, said as one instruction under the text */
  todo?: string;
  /** the step is done when this becomes true (checked a few times a second) */
  done?: (ws: Workspace) => boolean;
  /** ...or when one of these events happens */
  event?: (e: WsEvent) => boolean;
  /** "Do it for me": presses the real control, so it works exactly as a click would */
  doIt?: () => void;
}

const inStack = () => !!document.querySelector(".stackscreen");
const press = (sel: string) => () => document.querySelector<HTMLElement>(sel)?.click();

const STEPS: Step[] = [
  {
    screen: "any",
    mood: "wave",
    title: "Hello, I'm Pip.",
    text: [
      "Stackyard brings back a 1987 idea: anyone can build small apps out of cards, buttons and scripts written in plain English.",
      "Now an AI can build them for you, and you can still read every line and change it. Let me show you around: it takes about two minutes.",
    ],
  },
  {
    screen: "desk",
    target: 'ul.ds-pile[aria-label="Examples"]',
    mood: "happy",
    title: "Every disc is a stack",
    text: ["These are ready-made stacks: a midnight kitchen to explore, an arcade game, a shop till, a cartoon, a poem machine, a puzzle."],
  },
  {
    screen: "desk",
    target: ".ds-hang",
    mood: "happy",
    title: "Describe a new one here",
    text: [
      'Write what you want on the slate, like "a spelling quiz for my class", and press Enter. The AI writes the cards and the scripts, and Stackyard presses every button before you see it.',
      "The AI is for adults. Everything else works without it.",
    ],
  },
  {
    screen: "desk",
    target: 'ul.ds-pile[aria-label="Your discs"]',
    mood: "happy",
    title: "Your discs live here",
    text: ["What you make is saved here, in this browser. The blank disc starts a stack by hand."],
  },
  {
    screen: "desk",
    target: '[aria-describedby="ds-about-s:kitchen"]',
    mood: "think",
    title: "Open your first stack",
    text: ["A disc goes in the drive to play. You can drag it there, or just click it."],
    todo: "Click the Night Kitchen disc.",
    done: inStack,
    doIt: press('[aria-describedby="ds-about-s:kitchen"]'),
  },
  {
    screen: "stack",
    target: ".card-frame",
    mood: "happy",
    title: "This is a card",
    text: ["A stack is a pile of cards like this one. Buttons, fields (text) and pictures sit on it, and every button runs a short script when you click it."],
    todo: "Click a button on the card.",
    event: (e) => e.kind === "message" && e.msg === "mouseUp" && e.to.type === "part",
    doIt: press(".card-frame .part.btn"),
  },
  {
    screen: "stack",
    target: '.navbar .nav-btn[aria-label="Next card"]',
    mood: "happy",
    title: "Move between cards",
    text: ["The arrows under the card go to the next and previous card. The left and right arrow keys do the same."],
    todo: "Go to the next card.",
    event: (e) => e.kind === "card",
    doIt: press('.navbar .nav-btn[aria-label="Next card"]'),
  },
  {
    screen: "stack",
    target: ".navbar .switch",
    mood: "think",
    title: "See how it works",
    text: ["Reveal scripts outlines every part that has a script. Click one of them and you read its script instead of running it."],
    todo: "Turn on Reveal scripts.",
    done: (ws) => ws.showScripts,
    doIt: press(".navbar .switch input"),
  },
  {
    screen: "stack",
    target: ".dock",
    mood: "happy",
    title: "The dock keeps your panels",
    text: [
      "Along the bottom: the desk, your stacks, the AI, the Message box and the HyperTalk reference. The card list and the script panel tuck in here too, so the card has room.",
      "The script panel shows the script of whatever you point at.",
    ],
    todo: "Click Script in the dock.",
    done: () => !!document.querySelector('.stackscreen[data-lens="open"]'),
    doIt: press('.dock-item[aria-label="Show Script"]'),
  },
  {
    screen: "stack",
    target: ".lens .lights",
    mood: "think",
    title: "Every window has three lights",
    text: [
      "Red hides it: it goes back into the dock. Yellow rolls it up to its title bar. On the card's own window, green gives the card the whole screen and red takes the disc out.",
      "Windows such as the script editor can be dragged by their title bar.",
    ],
  },
  {
    screen: "stack",
    target: ".menubar .menus",
    mood: "happy",
    title: "The menus",
    text: [
      "File saves, exports a stack as one file and makes play links. Edit undoes. Go moves between cards. Tools has the Message box, where you type one line of HyperTalk and it runs. AI makes and changes stacks.",
    ],
  },
  {
    screen: "stack",
    target: ".mode-seg",
    mood: "think",
    title: "Change anything",
    text: ["Browse plays the stack. Author is where you change it: both panels open, every part gets an outline, even the invisible ones over a picture."],
    todo: "Click Author.",
    done: (ws) => ws.mode === "author",
    doIt: press(".mode-seg button:last-child"),
  },
  {
    screen: "stack",
    target: ".authorbar",
    mood: "happy",
    title: "Your tools",
    text: [
      "Add buttons, fields, shapes and pictures. Add, copy and delete cards. Open the script of the card, the background or the whole stack.",
      "Click any part on the card to select it: its script appears on the right, ready to edit. Drag it to move it. Press Browse to play again.",
    ],
  },
  {
    screen: "stack",
    target: ".bar-eject",
    mood: "happy",
    title: "Done? Eject.",
    text: ["Eject puts the disc back on the desk. Anything you changed is saved as one of your discs. Export, next to it, saves one file that anyone can open, offline, with no account."],
  },
  {
    screen: "any",
    mood: "wave",
    title: "You know your way around",
    text: [
      "The Welcome tour is next if you want it: five minutes on reading a script, changing one word, and building your own, with little tasks that tick off as you go.",
    ],
  },
];

type Box = { x: number; y: number; w: number; h: number };

/** The box around what is really drawn: the desk's piles and drive are empty boxes whose contents are placed absolutely. */
function boxOf(sel: string | undefined): Box | null {
  if (!sel) return null;
  const el = document.querySelector(sel);
  if (!el) return null;
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const n of [el, ...el.querySelectorAll("*")]) {
    const q = n.getBoundingClientRect();
    if (q.width < 2 || q.height < 2) continue;
    l = Math.min(l, q.left);
    t = Math.min(t, q.top);
    r = Math.max(r, q.right);
    b = Math.max(b, q.bottom);
  }
  if (!Number.isFinite(l)) return null;
  // a target that is off the screen has nothing to light up
  if (r <= 4 || b <= 4 || l >= innerWidth - 4 || t >= innerHeight - 4) return null;
  const pad = 8;
  l = Math.max(4, l - pad);
  t = Math.max(4, t - pad);
  r = Math.min(innerWidth - 4, r + pad);
  b = Math.min(innerHeight - 4, b + pad);
  return { x: l, y: t, w: r - l, h: b - t };
}

/** Room kept above the guide for Pip, who stands on its top edge, and around it from the screen's edges. */
const PIP_ROOM = 52;
const EDGE = 10;

/**
 * Where the guide goes: of the places beside, below, above and in each corner (all kept on the screen, with room for
 * Pip), the one that covers the least of the lit object; the first such place wins a tie, so beside comes first.
 */
function place(box: Box | null, w: number, h: number): { left: number; top: number } {
  const W = innerWidth, H = innerHeight;
  const clampX = (x: number) => Math.max(EDGE, Math.min(W - w - EDGE, x));
  const clampY = (y: number) => Math.max(PIP_ROOM, Math.min(H - h - EDGE, y));
  if (!box) return { left: clampX((W - w) / 2), top: clampY((H - h) / 2) };
  const gap = 14;
  const midX = box.x + box.w / 2 - w / 2;
  const spots = [
    { left: box.x + box.w + gap, top: box.y }, // right
    { left: box.x - w - gap, top: box.y }, // left
    { left: midX, top: box.y + box.h + gap + PIP_ROOM - 8 }, // below
    { left: midX, top: box.y - h - gap }, // above
    { left: EDGE, top: PIP_ROOM },
    { left: W - w - EDGE, top: PIP_ROOM },
    { left: EDGE, top: H - h - EDGE },
    { left: W - w - EDGE, top: H - h - EDGE },
  ].map((s) => ({ left: clampX(s.left), top: clampY(s.top) }));
  const covered = (s: { left: number; top: number }) =>
    Math.max(0, Math.min(s.left + w, box.x + box.w) - Math.max(s.left, box.x)) * Math.max(0, Math.min(s.top + h, box.y + box.h) - Math.max(s.top, box.y));
  return spots.reduce((best, s) => (covered(s) < covered(best) ? s : best));
}

export function Welcome({ ws, hidden }: { ws: Workspace; hidden: boolean }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState({ w: 380, h: 260 });
  const card = useRef<HTMLDivElement>(null);
  const step = STEPS[i]!;
  const last = i === STEPS.length - 1;
  const doneRef = useRef(false);

  const close = useCallback(() => {
    remember();
    ws.welcome = false;
    ws.emit();
  }, [ws]);
  // which way the walk is going, so a step with nothing to show on this screen is passed in that direction
  const dir = useRef(1);
  const next = useCallback(() => ((dir.current = 1), setI((n) => Math.min(STEPS.length - 1, n + 1))), []);
  const back = useCallback(() => ((dir.current = -1), setI((n) => Math.max(0, n - 1))), []);

  // keep the walk on the screen it is about: opening a disc early skips to the stack steps, ejecting goes back
  useEffect(() => {
    const t = window.setInterval(() => {
      const s = STEPS[i]!;
      const stackOpen = inStack();
      if (s.screen === "stack" && !stackOpen && !document.querySelector(".dl, .disc-loader")) setI(STEPS.findIndex((x) => x.todo === "Click the Night Kitchen disc."));
      else if (s.screen === "desk" && stackOpen && !s.done) setI(STEPS.findIndex((x) => x.screen === "stack"));
    }, 400);
    return () => clearInterval(t);
  }, [i]);

  // a task moves on when it becomes true during the step (not if it already was, so nothing is skipped unseen)
  useEffect(() => {
    if (!step.done) return;
    const was = step.done(ws);
    doneRef.current = false;
    const t = window.setInterval(() => {
      if (!doneRef.current && !was && step.done!(ws)) {
        doneRef.current = true;
        window.setTimeout(next, step.done === inStack ? 900 : 450); // a stack takes a moment to rise out of the drive
      }
    }, 200);
    return () => clearInterval(t);
  }, [i, step, ws, next]);
  useEffect(() => {
    if (!step.event) return;
    let fired = false;
    return ws.on((e) => {
      if (!fired && step.event!(e)) {
        fired = true;
        window.setTimeout(next, 600);
      }
    });
  }, [i, step, ws, next]);

  // measure the lit object and the guide itself, again when the screen moves or changes size
  const missingSince = useRef(0);
  useEffect(() => void (missingSince.current = 0), [i]);
  const measure = useCallback(() => {
    const s = STEPS[i]!;
    const b = boxOf(s.target);
    setBox(b);
    const c = card.current;
    if (c) setSize((z) => (z.w === c.offsetWidth && z.h === c.offsetHeight ? z : { w: c.offsetWidth, h: c.offsetHeight }));
    // some controls are not on every screen (on a phone, Browse and Author live in the Menu sheet): pass that step by
    if (s.target && !b && !hidden && (s.screen !== "stack" || inStack())) {
      missingSince.current ||= Date.now();
      if (Date.now() - missingSince.current > 1500) {
        missingSince.current = 0;
        setI((n) => Math.max(0, Math.min(STEPS.length - 1, n + dir.current)));
      }
    } else missingSince.current = 0;
  }, [i, hidden]);
  useLayoutEffect(() => {
    measure();
    const t = window.setInterval(measure, 300); // panels slide and the desk settles after it appears
    addEventListener("resize", measure);
    return () => (clearInterval(t), removeEventListener("resize", measure));
  }, [measure]);

  // the main button of each step gets the focus; Escape leaves. The page underneath keeps its own keys (arrow keys
  // still turn cards), so nothing else is taken over.
  useEffect(() => {
    if (!hidden) card.current?.querySelector<HTMLButtonElement>("button.default")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=alertdialog], .dialog-scrim") && (e.preventDefault(), close());
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [i, hidden, close]);

  // on a short screen a wider guide is a shorter one, which fits beside things more often
  const W = Math.min(innerHeight < 620 && innerWidth > 900 ? 430 : 380, innerWidth - EDGE * 2);
  const pos = place(box, W, size.h);
  const vw = innerWidth, vh = innerHeight;
  // the dim covers everything except the lit object. Only a step that asks you to do something lets a click through to
  // it; while Pip is only explaining, the lit object is there to look at, and clicking it does nothing.
  const dim = box ? `M0 0H${vw}V${vh}H0Z M${box.x} ${box.y}h${box.w}v${box.h}h${-box.w}Z` : `M0 0H${vw}V${vh}H0Z`;
  const lookOnly = !step.todo;

  return (
    <div className={`welcome${hidden ? " paused" : ""}`} role="dialog" aria-modal="false" aria-labelledby="welcome-title" aria-describedby="welcome-text">
      <svg className="welcome-dim" width={vw} height={vh} aria-hidden="true">
        <path d={dim} fillRule="evenodd" />
        {box && <rect className="welcome-ring" x={box.x} y={box.y} width={box.w} height={box.h} rx={14} />}
        {/* while Pip explains, a clear cover over the lit object keeps it from being clicked */}
        {box && lookOnly && <rect className="welcome-look" x={box.x} y={box.y} width={box.w} height={box.h} />}
      </svg>
      <div ref={card} className="welcome-card" style={{ left: pos.left, top: pos.top, width: W, maxHeight: vh - PIP_ROOM - EDGE }} key={i}>
        <div className="welcome-pip"><Pip mood={step.mood} scale={4} /></div>
        <div className="welcome-scroll">
          <span className="eyebrow">{i === 0 ? "Welcome to Stackyard" : last ? "All done" : `${i} of ${STEPS.length - 2}`}</span>
          <h2 id="welcome-title">{step.title}</h2>
          <div id="welcome-text">{step.text.map((t, n) => <p key={n}>{t}</p>)}</div>
          {step.todo && (
            <p className="welcome-todo">
              <span aria-hidden="true">→</span> {step.todo}
              {step.doIt && <button className="link" onClick={step.doIt}>Do it for me</button>}
            </p>
          )}
        </div>
        <div className="welcome-dots" aria-hidden="true">
          {STEPS.map((_, n) => <i key={n} className={n === i ? "on" : n < i ? "seen" : ""} />)}
        </div>
        <div className="welcome-foot">
          {i === 0 ? <button className="push" onClick={close}>Skip</button> : <button className="push" onClick={back}>Back</button>}
          {last ? (
            <span className="welcome-end">
              <button className="push" onClick={close}>Explore on my own</button>
              <button className="push default" onClick={() => (close(), void ws.startTour())}>Take the tour</button>
            </span>
          ) : (
            <button className={`push ${step.todo ? "" : "default"}`} onClick={next}>{i === 0 ? "Show me around" : step.todo ? "Skip this" : "Next"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
