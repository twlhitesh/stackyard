// Starter scripts for people who build by hand. Each is short, uses only words from the Language_Reference, and is
// checked by scripts/check-starters.ts (parse, then press the part on a copy of a stack) so none of them can break.

export type StarterFor = "button" | "field" | "card" | "background" | "stack";

export interface Starter {
  /** what it does, in a few plain words (shown on the chip) */
  label: string;
  script: string;
  /** a part the example talks to, which the checker creates and the editor mentions */
  needs?: { kind: "field"; name: string };
}

const s = (label: string, lines: string[], needs?: Starter["needs"]): Starter => ({ label, script: lines.join("\n"), needs });

export const STARTERS: Record<StarterFor, Starter[]> = {
  button: [
    s("Say something", ["-- show a message when someone clicks", "on mouseUp", '  answer "Hello!"', "end mouseUp"]),
    s("Go to the next card", ["-- turn the page", "on mouseUp", "  visual effect wipe left", "  go to next card", "end mouseUp"]),
    s("Go back a card", ["-- turn back a page", "on mouseUp", "  visual effect wipe right", "  go to prev card", "end mouseUp"]),
    s("Start again", ["-- back to the very first card", "on mouseUp", "  go to first card", "end mouseUp"]),
    s("Ask a name", ["-- ask a question and use the answer", "on mouseUp", '  ask "What is your name?"', "  if it is empty then exit mouseUp", '  answer "Nice to meet you, " & it & "!"', "end mouseUp"]),
    s("Count the clicks", ["-- the button counts how often it was clicked", "on mouseUp", "  global clicks", "  add 1 to clicks", '  set the name of me to "Clicked " & clicks', "end mouseUp"]),
    s("Add to a score", ["-- add 1 to the number in a field", "on mouseUp", '  add 1 to field "Score"', '  play "chime"', "end mouseUp"], { kind: "field", name: "Score" }),
    s("Roll a die", ["-- pick a number from 1 to 6", "on mouseUp", '  put random(6) into field "Result"', "end mouseUp"], { kind: "field", name: "Result" }),
    s("Play a sound", ["-- one of the built-in sounds", "on mouseUp", '  play "boing"', "end mouseUp"]),
    s("Hide and come back", ["-- vanish for a second", "on mouseUp", "  hide me", "  wait 1 second", "  show me", "end mouseUp"]),
    s("Right or wrong answer", ["-- check what someone typed", "on mouseUp", '  if field "Answer" is "Paris" then', '    play "chime"', '    answer "Right!"', "  else", '    answer "Not quite. Try again."', "  end if", "end mouseUp"], { kind: "field", name: "Answer" }),
  ],
  field: [
    s("Check the answer", ["-- runs when someone leaves the field after typing", "on closeField", '  if me is "Paris" then answer "Right!"', "end closeField"]),
    s("Clicking says something", ["-- a locked field can be clicked like a button", "on mouseUp", '  answer "You clicked the text."', "end mouseUp"]),
  ],
  card: [
    s("Welcome sound", ["-- play a sound each time this card opens", "on openCard", '  play "chime"', "end openCard"]),
    s("Show today's date", ["-- fill a field when the card opens", "on openCard", '  put the date into field "Today"', "end openCard"], { kind: "field", name: "Today" }),
    s("A key does something", ["-- press the h key on this card to hear a sound", "on keyDown theKey", '  if theKey is "h" then play "chime"', "end keyDown"]),
  ],
  background: [
    s("Every card plays a sound", ["-- runs for every card that shares this background", "on openCard", '  play "click"', "end openCard"]),
  ],
  stack: [
    s("Start a score at zero", ["-- runs once, when the stack opens", "on openStack", "  global score", "  put 0 into score", "end openStack"]),
    s("Say hello on open", ["-- greet whoever opens the stack", "on openStack", '  answer "Welcome!"', "end openStack"]),
  ],
};

/** The message a script's first handler answers, like "mouseUp". */
function handlerName(script: string): string | null {
  return /^\s*on\s+(\w+)/im.exec(script)?.[1] ?? null;
}

/**
 * Put a starter into a script. An empty script becomes the starter. If the script already answers the same message,
 * that handler is replaced; otherwise the starter is added at the end, so nothing someone wrote is lost silently.
 */
export function insertStarter(current: string, starter: Starter): string {
  if (!current.trim()) return starter.script;
  const name = handlerName(starter.script.replace(/^\s*--.*$/gm, ""));
  if (name) {
    const block = new RegExp(`(^\\s*--[^\\n]*\\n)?^\\s*on\\s+${name}\\b[\\s\\S]*?^\\s*end\\s+${name}\\b[^\\n]*`, "im");
    if (block.test(current)) return current.replace(block, starter.script);
  }
  return `${current.replace(/\s+$/, "")}\n\n${starter.script}`;
}
