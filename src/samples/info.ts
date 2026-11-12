// What each sample is for, what it shows off, and what to try in it. The numbers are counted from the
// real stack, so they are always true.

import type { Stack } from "../model/types";

export interface SampleInfo {
  kind: string;
  pitch: string;
  shows: string[];
  tryThis: { text: string; part?: string }[];
}

export const SAMPLE_INFO: Record<string, SampleInfo> = {
  kitchen: {
    kind: "Point and click",
    pitch: "Midnight in a cottage kitchen. Click the kettle, the jar and the cupboard to find a snack for the cat. The jar stays stuck until your hands are warm.",
    shows: ["invisible buttons laid over a picture", "a basket kept in a global variable", "one if/then that makes a puzzle"],
    tryThis: [
      { text: "Open the Jar script: the lid only opens once the basket has tea.", part: "Jar" },
      { text: "In Author mode, the invisible buttons show their outlines over the picture." },
    ],
  },
  ghost: {
    kind: "Cartoon",
    pitch: "A cartoon made of ten cards. The Play button shows each card, then waits. Change `wait 6` to `wait 1` and the ghost flies.",
    shows: ["animation as a loop over cards", "the same picture with a drawing on each frame"],
    tryThis: [{ text: "Open the Play script and change the number after wait.", part: "Play" }],
  },
  poem: {
    kind: "Word machine",
    pitch: "Picks one line from each of three word lists and makes a poem. Type your own lines into the lists and it writes with your words.",
    shows: ["any line of a field", "reading fields on another card behind a locked screen", "fields you can type in"],
    tryThis: [
      { text: "Add a line to the Starts list, then make a few poems.", part: "Word lists" },
      { text: "Keep a poem you like, then open the notebook." },
    ],
  },
  hunt: {
    kind: "Arcade game",
    pitch: "Press Start and steer Pip with the arrow keys. The ghost drifts by itself; catch it five times in Pip's lantern light. The whole game is seven short handlers.",
    shows: ["the arrowKey message to steer", "the idle message to move things by themselves", "set the loc and is within, for where things are"],
    tryThis: [
      { text: "Make the ghost faster: in the stack script, change `put 4 into dx` to `put 9 into dx`. Make Pip faster: change the 14s in the card's arrowKey handler." },
      { text: "Open the Start script: it puts everything back where it began.", part: "Start" },
    ],
  },
  lights: {
    kind: "Puzzle",
    pitch: "Twenty-five lights. Each press flips a light and its neighbours. Turn them all off. The whole game is three short handlers in the stack script.",
    shows: ["handlers you write yourself (press, flip, checkWin)", "the hilite of a button", "repeat with a counter"],
    tryThis: [{ text: "Open the stack script (Object menu) and read `press`: it is the whole rule." }],
  },
  shop: {
    kind: "Shop till",
    pitch: "Ring up bread, milk and eggs, see the receipt grow, and work out the change. Each price lives in one line of its button's script.",
    shows: ["a running total in a global variable", "ask for a number, then compare it", "a receipt built line by line"],
    tryThis: [{ text: "Open the Milk script and change its price.", part: "Milk" }],
  },
  built: {
    kind: "Behind the scenes",
    pitch: "How this was built with Kiro: specs, steering, hooks and the MCP server. One card each, including what failed.",
    shows: ["a stack used as a slide deck", "real file names for every feature"],
    tryThis: [{ text: "Each card lists the files in the repository that back it up." }],
  },
  tour: {
    kind: "Guided tour",
    pitch: "A short walk through: click, read a script, change a word, make Pip jump, ask the AI.",
    shows: ["animation in plain HyperTalk", "fields, variables and visual effects"],
    tryThis: [{ text: "You can open the script behind every animation here." }],
  },
};

export interface StackStats {
  cards: number;
  scripts: number;
  lines: number;
}

/** How many cards, scripts and lines of HyperTalk a stack has. */
export function stackStats(stack: Stack): StackStats {
  const scripts = [stack.script, ...stack.backgrounds.flatMap((b) => [b.script, ...b.parts.map((p) => p.script)]), ...stack.cards.flatMap((c) => [c.script, ...c.parts.map((p) => p.script)])].filter((s) => s.trim());
  const lines = scripts.reduce((n, s) => n + s.split("\n").filter((l) => l.trim()).length, 0);
  return { cards: stack.cards.length, scripts: scripts.length, lines };
}

export function statsLine(s: StackStats): string {
  return `${s.cards} card${s.cards === 1 ? "" : "s"} · ${s.scripts} script${s.scripts === 1 ? "" : "s"} · ${s.lines} lines of HyperTalk`;
}
