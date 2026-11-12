// Values are text. Numbers are converted when an operator needs them.

import type { ObjectRef } from "../model/types.js";

export class HyperTalkError extends Error {
  /** The object whose script failed, so the error dialog can open it. */
  ref?: ObjectRef;
  constructor(
    message: string,
    public line = 0,
    public objectName = "",
    public handlerName = "",
    /** true when the Run was stopped by a limit or by the person, not by a script bug */
    public stopped = false,
  ) {
    super(message);
  }
}

const NUM_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** Strict: undefined when the text is not a number. */
export function toNum(s: string): number | undefined {
  const t = s.trim();
  if (!NUM_RE.test(t)) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Arithmetic treats empty text as 0, as HyperTalk does. */
export function arithNum(s: string): number | undefined {
  return s.trim() === "" ? 0 : toNum(s);
}

export function fmtNum(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return String(n === 0 ? 0 : n);
  if (Math.abs(n) >= 1e21) return String(n);
  const s = n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  return s === "-0" ? "0" : s;
}

export function fmtBool(b: boolean): string {
  return b ? "true" : "false";
}

export function compareValues(a: string, b: string): number {
  const na = toNum(a);
  const nb = toNum(b);
  if (na !== undefined && nb !== undefined) return na < nb ? -1 : na > nb ? 1 : 0;
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  return la < lb ? -1 : la > lb ? 1 : 0;
}

export function asBool(v: string): boolean | undefined {
  const t = v.trim().toLowerCase();
  if (t === "true") return true;
  if (t === "false") return false;
  return undefined;
}

export const MAX_VALUE_CHARS = 1_000_000;
