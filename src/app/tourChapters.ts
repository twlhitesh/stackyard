// The tour's chapters: what each one teaches, which tour cards it uses, and how each task is checked.
// Tasks are checked from what really happens in the app (a click reaching a button, a script saved...).

import type { ObjectRef } from "../model/types";
import type { Mood } from "./Sprite";
import type { Workspace, WsEvent } from "./store";

export interface TourCtx {
  ws: Workspace;
  /** the name of the part a reference points to, or "" */
  partName(ref: ObjectRef): string;
  /** a counter this task keeps between events */
  count(key: string, by?: number): number;
  isDone(taskId: string): boolean;
}

export interface Task {
  id: string;
  text: string;
  /** checked on every event */
  onEvent?: (e: WsEvent, c: TourCtx) => boolean;
  /** checked whenever the screen updates */
  now?: (ws: Workspace) => boolean;
  /** a button that does the step for people on a touch screen or who are stuck */
  help?: { label: string; run: (ws: Workspace) => void };
  optional?: boolean;
}

export interface Note {
  line: string;
  says: string;
}

export interface Chapter {
  id: string;
  cards: string[];
  title: string;
  mood: Mood;
  icon: "talk" | "note" | "wrench" | "planet" | "moon" | "check" | "house" | "pot";
  text: string[];
  tasks: Task[];
  notes?: Note[];
  ai?: boolean;
  finale?: boolean;
}

const clicked = (name: string) => (e: WsEvent, c: TourCtx) => e.kind === "message" && e.msg === "mouseUp" && e.to.type === "part" && c.partName(e.to) === name;
const opened = (name: string) => (e: WsEvent, c: TourCtx) => e.kind === "scriptOpened" && e.ref.type === "part" && c.partName(e.ref) === name;

function openScriptOf(ws: Workspace, name: string): void {
  const card = ws.card;
  const p = card?.parts.find((x) => x.name === name);
  if (!card || !p) return;
  ws.panels.script = { ref: { type: "part", id: p.id, layer: "card", owner: card.id } };
  ws.emit();
}

export const CHAPTERS: Chapter[] = [
  {
    id: "hello",
    cards: ["Hello"],
    title: "Meet a card",
    mood: "wave",
    icon: "talk",
    text: ["A stack is a pile of cards. Each card is one screen, with buttons, text and pictures on it.", "Pip is a button too: a picture with no border. Everything you see is something you can open and change."],
    tasks: [
      { id: "hello-click", text: "Click Say hello.", onEvent: clicked("Say hello") },
      { id: "hello-poke", text: "Poke Pip.", onEvent: clicked("Pip"), optional: true },
    ],
  },
  {
    id: "read",
    cards: ["Read it"],
    title: "Every button has a script",
    mood: "think",
    icon: "note",
    text: ["Behind every button is a script: a few lines of HyperTalk that say what happens when you click.", "Point at Greet me and its script appears in the Script panel. Press Edit script to open it. (Ctrl + Alt + click on the button does the same.)"],
    tasks: [{ id: "read-open", text: "Open the script of Greet me.", onEvent: opened("Greet me"), help: { label: "Open it for me", run: (ws) => openScriptOf(ws, "Greet me") } }],
    notes: [
      { line: "on mouseUp", says: "When the click finishes..." },
      { line: "-- say hello to whoever clicks", says: "A note for people. Lines that start with -- don't run." },
      { line: 'answer "Hello there!"', says: "...show a message with these words." },
      { line: "end mouseUp", says: "That's all for this click." },
    ],
  },
  {
    id: "change",
    cards: ["Change it"],
    title: "Change one word",
    mood: "happy",
    icon: "wrench",
    text: ["This is the idea behind Stackyard: you can change something without understanding all of it.", "Open the script of Greet me, replace Hello there! with anything you like, and press Save."],
    tasks: [
      {
        id: "change-save",
        text: "Change the words and press Save.",
        onEvent: (e, c) => e.kind === "scriptSaved" && e.ref.type === "part" && c.partName(e.ref) === "Greet me" && /answer\s+"/.test(e.text) && !e.text.includes('"Hello there!"'),
        help: { label: "Open the script", run: (ws) => openScriptOf(ws, "Greet me") },
      },
      { id: "change-run", text: "Click Greet me and see your words.", onEvent: (e, c) => c.isDone("change-save") && e.kind === "answer" && e.text !== "Hello there!" },
    ],
  },
  {
    id: "move",
    cards: ["Make it move"],
    title: "Scripts can move things",
    mood: "happy",
    icon: "planet",
    text: ["Animation is just a loop: change Pip's picture, move him, wait a moment, and again.", "Press Jump. Then open its script, change 3 to 10, save, and press Jump again."],
    tasks: [
      { id: "move-jump", text: "Press Jump.", onEvent: clicked("Jump") },
      {
        id: "move-edit",
        text: "Make him jump more times.",
        onEvent: (e, c) => e.kind === "scriptSaved" && e.ref.type === "part" && c.partName(e.ref) === "Jump" && /repeat\s+(\d+)\s+times/.test(e.text) && !/repeat\s+3\s+times/.test(e.text),
        help: { label: "Open the script", run: (ws) => openScriptOf(ws, "Jump") },
      },
      { id: "move-walk", text: "Press Walk.", onEvent: clicked("Walk"), optional: true },
    ],
    notes: [
      { line: "repeat 3 times", says: "Run the lines inside again, 3 times." },
      { line: 'set the icon of button "Pip" to "pip-cheer"', says: "Swap Pip's picture." },
      { line: 'set the top of button "Pip" to 112', says: "Move him up." },
      { line: "wait 5 ticks", says: "Pause for 5/60 of a second." },
    ],
  },
  {
    id: "effects",
    cards: ["Effects", "Arrived"],
    title: "Cards and transitions",
    mood: "happy",
    icon: "moon",
    text: ["visual effect chooses how the next card appears: dissolve, iris, wipe, push and more.", "The dissolve is drawn in pure black and white, one dither pattern at a time, the way 1980s screens did it."],
    tasks: [
      {
        id: "effects-two",
        text: "Try two different effects.",
        onEvent: (e, c) => {
          if (e.kind !== "card" || !e.effect) return false;
          if (c.count(`fx:${e.effect}`) === 0) c.count("fx-kinds", 1);
          c.count(`fx:${e.effect}`, 1);
          return c.count("fx-kinds") >= 2;
        },
      },
    ],
  },
  {
    id: "remember",
    cards: ["Remember"],
    title: "Fields hold text",
    mood: "think",
    icon: "pot",
    text: ["A field holds text. Scripts can read it, change it, and do math with it.", "Type your name, then press Greet me by name. Then press Add one a few times."],
    tasks: [
      { id: "remember-name", text: "Get greeted by your own name.", onEvent: (e) => e.kind === "answer" && e.text.startsWith("Nice to meet you, ") && !e.text.includes("friend") },
      { id: "remember-count", text: "Press Add one three times.", onEvent: (e, c) => clicked("Add one")(e, c) && c.count("adds", 1) >= 3 },
    ],
    notes: [
      { line: 'put field "Name" into who', says: "Copy what you typed into a variable called who." },
      { line: 'add 1 to field "Clicks"', says: "Fields can hold numbers, and math just works." },
    ],
  },
  {
    id: "look",
    cards: ["Look closer"],
    title: "Pictures can be clicked",
    mood: "think",
    icon: "moon",
    text: ["The best old stacks were pictures full of secrets: click the kettle, the door, the moon.", "The trick is a button with no border and no name, laid over part of the picture. Find both hidden buttons, then turn on Reveal scripts at the bottom to see them."],
    tasks: [
      { id: "look-lantern", text: "Click the lantern.", onEvent: clicked("Lantern") },
      { id: "look-stones", text: "Find the other hidden button.", onEvent: clicked("Stones") },
    ],
  },
  {
    id: "ai",
    cards: ["AI"],
    title: "Meet the AI co-author",
    mood: "wave",
    icon: "check",
    text: ["Describe an app in plain words. The AI writes the cards and the HyperTalk, using only commands Stackyard knows, and draws a black-and-white picture for every card.", "Before you see anything, Stackyard parses every script and presses every button on a hidden copy. Problems go back to the AI, up to three times."],
    tasks: [{ id: "ai-open", text: "Ask the AI for an app.", onEvent: (e) => e.kind === "ai", help: { label: "Try: a times-table game", run: (ws) => ws.openAi("create", "A times-table practice game with a score and a happy message at the end") } }],
    ai: true,
  },
  {
    id: "build",
    cards: ["Build"],
    title: "Make your own",
    mood: "think",
    icon: "wrench",
    text: ["Author mode is where you build by hand: add buttons, fields and shapes, drag them where you like, and give them scripts.", "Switch to Author, pick Button, and click inside the dotted box."],
    tasks: [
      { id: "build-author", text: "Switch to Author mode.", now: (ws) => ws.mode === "author", help: { label: "Switch for me", run: (ws) => ((ws.mode = "author"), ws.emit()) } },
      { id: "build-add", text: "Add a button.", onEvent: (e) => e.kind === "partAdded" },
      { id: "build-script", text: "Give it a script (double-click it, then Script...).", onEvent: (e, c) => c.isDone("build-add") && e.kind === "scriptSaved", optional: true },
    ],
  },
  {
    id: "keep",
    cards: ["Keep it"],
    title: "Keep it forever",
    mood: "happy",
    icon: "house",
    text: ["Export saves the whole stack as one HTML file. It runs offline, needs no account, and anyone can open its scripts.", "Share a play link to send a small stack in a single URL."],
    tasks: [{ id: "keep-export", text: "Export this stack (optional).", onEvent: (e) => e.kind === "export", optional: true }],
  },
  {
    id: "explore",
    cards: ["Explore"],
    title: "Now it's your turn",
    mood: "wave",
    icon: "house",
    text: ["Open an example to see what Stackyard can do, or describe your own app to the AI."],
    tasks: [],
    finale: true,
  },
];

export function chapterOfCard(name: string): number {
  const i = CHAPTERS.findIndex((c) => c.cards.includes(name));
  return i < 0 ? 0 : i;
}

/** A chapter is done when its required tasks are; one with only optional tasks needs one of them. */
export function chapterDone(ch: Chapter, done: Set<string>): boolean {
  const required = ch.tasks.filter((t) => !t.optional);
  return required.length ? required.every((t) => done.has(t.id)) : ch.tasks.some((t) => done.has(t.id));
}
