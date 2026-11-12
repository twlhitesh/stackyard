// Colors HyperTalk for reading. Purely visual: the interpreter never sees this.

import type { ReactNode } from "react";

const CONTROL = new Set(["on", "end", "function", "if", "then", "else", "repeat", "with", "times", "while", "until", "forever", "exit", "next", "pass", "return", "global", "down"]);
const COMMANDS = new Set(["put", "get", "set", "go", "answer", "ask", "find", "show", "hide", "beep", "play", "visual", "effect", "wait", "add", "subtract", "multiply", "divide", "send", "lock", "unlock", "screen", "delete", "sort", "push", "pop"]);
const WORDS = new Set(["into", "after", "before", "of", "to", "the", "card", "cd", "button", "btn", "field", "fld", "background", "bkgnd", "stack", "me", "it", "word", "words", "item", "items", "line", "lines", "char", "chars", "number", "contains", "is", "in", "not", "and", "or", "first", "last", "prev", "previous", "back", "empty", "return", "true", "false", "seconds", "second", "ticks", "tick", "by", "from", "there", "no", "ascending", "descending", "numeric", "text"]);

function lineTokens(line: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(--.*$)|("[^"]*"?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(line))) {
    const k = `${key}-${i++}`;
    if (m[1]) out.push(<span key={k} className="tk-comment">{m[1]}</span>);
    else if (m[2]) out.push(<span key={k} className="tk-string">{m[2]}</span>);
    else if (m[3]) out.push(<span key={k} className="tk-number">{m[3]}</span>);
    else if (m[4]) {
      const w = m[4].toLowerCase();
      const cls = CONTROL.has(w) ? "tk-control" : COMMANDS.has(w) ? "tk-command" : WORDS.has(w) ? "tk-word" : "tk-name";
      out.push(<span key={k} className={cls}>{m[4]}</span>);
    } else out.push(m[0]);
  }
  return out;
}

/** A script as numbered, colored lines. `mark` highlights some lines (1-based). */
export function Highlighted({ text, mark = [], label }: { text: string; mark?: number[]; label?: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  // with a label, the block can be reached with the keyboard, so a long script can be scrolled
  return (
    <pre className="code" tabIndex={label ? 0 : undefined} aria-label={label}>
      {lines.map((l, i) => (
        <span key={i} className={`code-line ${mark.includes(i + 1) ? "marked" : ""}`}>
          <span className="code-num" aria-hidden="true">{i + 1}</span>
          <span className="code-text">{l ? lineTokens(l, String(i)) : "\u00a0"}</span>
        </span>
      ))}
    </pre>
  );
}

const WHEN: Record<string, string> = {
  mouseup: "When it is clicked",
  mousedown: "When it is pressed",
  mouseenter: "When the pointer moves onto it",
  mouseleave: "When the pointer leaves it",
  opencard: "When this card opens",
  closecard: "When this card closes",
  openstack: "When the stack opens",
  openbackground: "When a card with this background opens",
  keydown: "When a key is pressed",
  openfield: "When someone starts typing in it",
  closefield: "When someone finishes typing in it",
  returninfield: "When Return is pressed in it",
};

/** Each handler's first comment, the plain-words line every Stackyard script starts with. */
export function plainWords(script: string): { when: string; what: string }[] {
  const out: { when: string; what: string }[] = [];
  const re = /^\s*(on|function)\s+(\w+)[^\n]*\n\s*--\s*(.+)$/gim;
  let m: RegExpExecArray | null;
  while ((m = re.exec(script))) {
    const name = m[2]!;
    const when = m[1]!.toLowerCase() === "function" ? `The function ${name}` : (WHEN[name.toLowerCase()] ?? `When it gets "${name}"`);
    out.push({ when, what: m[3]!.trim() });
  }
  return out;
}
