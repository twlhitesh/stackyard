// Mechanical repairs for scripts the AI writes. Each one fixes a slip that models make again and again and that has
// only one sensible meaning, so the fix is made here instead of spending a whole retry (15 to 25 seconds) on it.
// Nothing here changes what a script is meant to do: it only declares shared variables where they are used and
// gives them a starting value before anything reads them.

import type { Stack } from "../../src/model/types.js";

/** The code of a script without comments and without the insides of strings. */
const stripCode = (s: string) => s.replace(/--[^\n]*/g, "").replace(/"[^"\n]*"/g, '""');

interface Handler {
  start: number;
  end: number;
  name: string;
}

function handlers(lines: string[]): Handler[] {
  const out: Handler[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(?:on|function)\s+([A-Za-z_]\w*)/i.exec(lines[i]!);
    if (!m) continue;
    let end = lines.length - 1;
    const closer = new RegExp(`^\\s*end\\s+${m[1]}\\b`, "i");
    for (let j = i + 1; j < lines.length; j++) {
      if (closer.test(lines[j]!)) {
        end = j;
        break;
      }
    }
    out.push({ start: i, end, name: m[1]! });
    i = end;
  }
  return out;
}

/** Every script in the stack, as a place to read and write it. */
function scripts(stack: Stack): { get: () => string; set: (s: string) => void }[] {
  const out: { get: () => string; set: (s: string) => void }[] = [{ get: () => stack.script, set: (s) => (stack.script = s) }];
  for (const h of [...stack.backgrounds, ...stack.cards]) {
    out.push({ get: () => h.script, set: (s) => (h.script = s) });
    for (const p of h.parts) out.push({ get: () => p.script, set: (s) => (p.script = s) });
  }
  return out;
}

/** The names a piece of code declares with `global`, in lower case, with their first spelling. */
function declaredIn(code: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of code.matchAll(/^\s*global\s+(.+)$/gim)) {
    for (const n of m[1]!.split(/[\s,]+/)) if (/^[A-Za-z_]\w*$/.test(n) && !out.has(n.toLowerCase())) out.set(n.toLowerCase(), n);
  }
  return out;
}

/** Is this variable used as a number anywhere (arithmetic, a comparison with a number, a chunk number)? */
function isNumeric(name: string, code: string): boolean {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [
    new RegExp(`\\b(add|subtract)\\b[^\\n]*\\b(to|from)\\s+${n}\\b`, "i"),
    new RegExp(`\\b(multiply|divide)\\s+${n}\\b`, "i"),
    new RegExp(`\\b${n}\\s*(\\+|-|\\*|/|<=|>=|<|>|\\bmod\\b|\\bdiv\\b)`, "i"),
    new RegExp(`(\\+|-|\\*|/|<=|>=|<|>)\\s*${n}\\b`, "i"),
    new RegExp(`\\b${n}\\s*(=|<>)\\s*-?\\d`, "i"),
    new RegExp(`\\b(item|line|word|char|character)\\s+${n}\\b`, "i"),
    new RegExp(`\\brepeat\\s+${n}\\s+times`, "i"),
  ].some((r) => r.test(code));
}

/**
 * 1. A name declared `global` in any script is declared in every handler that uses it (the usual slip: `global score`
 *    in one handler and a bare `score` in the next, which is then a different, empty variable).
 * 2. Every shared variable gets a starting value in the stack's `on openStack`, before the first card's
 *    `on openCard` can read it. The model's own assignments in `on openStack` stay and run after these.
 */
export function repairGlobals(stack: Stack): void {
  const all = new Map<string, string>();
  for (const s of scripts(stack)) for (const [k, v] of declaredIn(stripCode(s.get()))) if (!all.has(k)) all.set(k, v);
  if (all.size === 0) return;

  for (const s of scripts(stack)) {
    const lines = s.get().split("\n");
    let changed = false;
    for (const h of handlers(lines).reverse()) {
      const header = lines[h.start]!;
      const code = stripCode(lines.slice(h.start + 1, h.end).join("\n"));
      const have = declaredIn(code);
      const missing = [...all]
        .filter(([k, v]) => !have.has(k) && new RegExp(`\\b${k}\\b`, "i").test(code) && !new RegExp(`\\b${k}\\b`, "i").test(header) && v.length > 0)
        .map(([, v]) => v);
      if (!missing.length) continue;
      const at = /^\s*--/.test(lines[h.start + 1] ?? "") ? h.start + 2 : h.start + 1;
      lines.splice(at, 0, `  global ${missing.join(", ")}`);
      changed = true;
    }
    if (changed) s.set(lines.join("\n"));
  }

  // starting values
  const everything = scripts(stack).map((s) => stripCode(s.get())).join("\n");
  const lines = stack.script.split("\n");
  const open = handlers(lines).find((h) => h.name.toLowerCase() === "openstack");
  const openCode = open ? stripCode(lines.slice(open.start + 1, open.end).join("\n")) : "";
  const todo = [...all.values()].filter((v) => {
    const n = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return !new RegExp(`\\b(into|before|after)\\s+${n}\\b`, "i").test(openCode) && !new RegExp(`\\b(add|subtract)\\b[^\\n]*\\b(to|from)\\s+${n}\\b`, "i").test(openCode);
  });
  if (!todo.length) return;
  const block = [`  global ${todo.join(", ")}`, ...todo.map((v) => `  put ${isNumeric(v, everything) ? "0" : "empty"} into ${v}`)];
  if (open) {
    const at = /^\s*--/.test(lines[open.start + 1] ?? "") ? open.start + 2 : open.start + 1;
    lines.splice(at, 0, ...block);
  } else {
    lines.unshift("on openStack", "  -- give every shared variable its starting value", ...block, "end openStack", "");
  }
  stack.script = lines.join("\n");
}

const SYMBOLS: Record<string, string> = { "\u2018": "'", "\u2019": "'", "\u2013": "-", "\u2014": "-", "\u2212": "-", "\u2026": "...", "\u00d7": "*", "\u00f7": "/", "\u2260": "<>", "\u2264": "<=", "\u2265": ">=", "\u00a0": " " };

/**
 * Models paste typographic characters (curly quotes, long dashes, the not-equal sign) into scripts, which the lexer
 * rejects. Outside of strings and comments they become their plain equivalents; inside strings they stay as written.
 */
export function normalizeSymbols(script: string): string {
  return script
    .split("\n")
    .map((line) => {
      let out = "";
      let inStr = false;
      let curly = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]!;
        if (inStr) {
          if (curly && (ch === "\u201d" || ch === "\u201c")) {
            out += '"';
            inStr = false;
            continue;
          }
          if (!curly && ch === '"') inStr = false;
          out += ch;
          continue;
        }
        if (ch === "-" && line[i + 1] === "-") {
          out += line.slice(i);
          break;
        }
        if (ch === '"') {
          inStr = true;
          curly = false;
          out += ch;
        } else if (ch === "\u201c" || ch === "\u201d" || ch === "\u201e") {
          inStr = true;
          curly = true;
          out += '"';
        } else out += SYMBOLS[ch] ?? ch;
      }
      return out;
    })
    .join("\n");
}