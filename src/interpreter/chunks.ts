// Pure helpers for char/word/item/line chunks. Indexes are 1-based.

import type { ChunkType } from "./ast.js";

export interface Span {
  start: number;
  end: number; // exclusive
}

/** All spans of the given chunk type in the text. */
export function spansOf(text: string, type: ChunkType, delim = ","): Span[] {
  const out: Span[] = [];
  if (type === "char") {
    for (let i = 0; i < text.length; i++) out.push({ start: i, end: i + 1 });
    return out;
  }
  if (type === "word") {
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) out.push({ start: m.index, end: m.index + m[0].length });
    return out;
  }
  if (text === "") return out;
  const sep = type === "line" ? "\n" : delim;
  let start = 0;
  for (;;) {
    const at = text.indexOf(sep, start);
    if (at < 0) {
      out.push({ start, end: text.length });
      return out;
    }
    out.push({ start, end: at });
    start = at + sep.length;
  }
}

export function countChunks(text: string, type: ChunkType, delim = ","): number {
  return spansOf(text, type, delim).length;
}

/** Resolve an ordinal word to a number given how many chunks exist. */
export function ordinalIndex(word: string, count: number): number | undefined {
  const names = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
  const i = names.indexOf(word);
  if (i >= 0) return i + 1;
  if (word === "last") return Math.max(count, 1);
  if (word === "middle") return Math.max(Math.ceil(count / 2), 1);
  if (word === "any") return count === 0 ? 1 : 1 + Math.floor(Math.random() * count);
  return undefined;
}

export function getChunk(text: string, type: ChunkType, a: number, b: number, delim = ","): string {
  const sp = spansOf(text, type, delim);
  const from = Math.max(1, Math.floor(a));
  const to = Math.min(sp.length, Math.floor(b));
  if (from > sp.length || to < from) return "";
  return text.slice(sp[from - 1]!.start, sp[to - 1]!.end);
}

/** Replace, or insert before/after, a chunk. Returns the new text. */
export function putChunk(text: string, type: ChunkType, a: number, b: number, value: string, mode: "into" | "before" | "after", delim = ","): string {
  const sp = spansOf(text, type, delim);
  const from = Math.max(1, Math.floor(a));
  const to = Math.max(from, Math.floor(b));
  if (from > sp.length) {
    // chunk is past the end: add separators so the new chunk becomes number `from`
    const sep = type === "line" ? "\n" : type === "item" ? delim : type === "word" ? " " : "";
    const count = sp.length;
    const seps = type === "char" ? 0 : count === 0 && type !== "word" ? from - 1 : count === 0 ? 0 : from - count;
    return text + sep.repeat(Math.max(0, seps)) + value;
  }
  const first = sp[from - 1]!;
  const last = sp[Math.min(to, sp.length) - 1]!;
  if (mode === "into") return text.slice(0, first.start) + value + text.slice(last.end);
  if (mode === "before") return text.slice(0, first.start) + value + text.slice(first.start);
  return text.slice(0, last.end) + value + text.slice(last.end);
}

/**
 * Remove a chunk and one delimiter next to it, so no empty line or item is left behind (HyperTalk's `delete`).
 * Deleting past the end changes nothing.
 */
export function deleteChunk(text: string, type: ChunkType, a: number, b: number, delim = ","): string {
  const sp = spansOf(text, type, delim);
  const from = Math.max(1, Math.floor(a));
  const to = Math.min(sp.length, Math.max(from, Math.floor(b)));
  if (from > sp.length) return text;
  let start = sp[from - 1]!.start;
  let end = sp[to - 1]!.end;
  if (type === "char") return text.slice(0, start) + text.slice(end);
  if (to < sp.length) end = sp[to]!.start; // take the delimiter (or the spaces) after it
  else if (from > 1) start = sp[from - 2]!.end; // the last one: take the delimiter before it
  return text.slice(0, start) + text.slice(end);
}

/** Sort the lines or items of some text. Text sorts ignore capital letters; numeric sorts put non-numbers last. */
export function sortChunks(text: string, type: "line" | "item", descending: boolean, numeric: boolean, delim = ","): string {
  const sep = type === "line" ? "\n" : delim;
  const parts = text.split(sep);
  const num = (s: string) => {
    const n = Number(s.trim());
    return s.trim() !== "" && Number.isFinite(n) ? n : undefined;
  };
  const cmp = (x: string, y: string): number => {
    if (numeric) {
      const nx = num(x), ny = num(y);
      if (nx === undefined || ny === undefined) return nx === undefined ? (ny === undefined ? 0 : 1) : -1;
      return nx - ny;
    }
    return x.localeCompare(y, "en", { sensitivity: "base" });
  };
  // non-numbers stay last whichever way the sort goes
  parts.sort((x, y) => {
    const c = cmp(x, y);
    if (numeric && (num(x) === undefined || num(y) === undefined)) return c;
    return descending ? -c : c;
  });
  return parts.join(sep);
}
