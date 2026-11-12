// Checks untrusted stack data (saved, imported or AI-made) and rebuilds it field by field.

import { CARD_H, CARD_W, FORMAT_VERSION, PICTURE_MAX_SCALE, makeButton, makeField, makeGraphic, type Background, type Card, type Part, type Picture, type Stack } from "./types.js";

export const MAX_STACK_BYTES = 5 * 1024 * 1024;
const LIMITS = { name: 100, script: 30000, text: 200000, cards: 500, backgrounds: 100, parts: 200, picture: 400000 };

export type LoadResult = { ok: true; stack: Stack } | { ok: false; error: string };

class Bad extends Error {}
const bad = (m: string): never => {
  throw new Bad(m);
};
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function str(x: unknown, what: string, max: number, dflt = ""): string {
  if (x === undefined) return dflt;
  if (typeof x !== "string") return bad(`${what} must be text.`);
  if (x.length > max) return bad(`${what} is too long (the limit is ${max.toLocaleString("en-US")} characters).`);
  return x;
}
function int(x: unknown, what: string, dflt: number, min = -100000, max = 100000): number {
  if (x === undefined) return dflt;
  if (typeof x !== "number" || !Number.isInteger(x) || x < min || x > max) return bad(`${what} must be a whole number between ${min} and ${max}.`);
  return x;
}
function bool(x: unknown, what: string, dflt: boolean): boolean {
  if (x === undefined) return dflt;
  if (typeof x !== "boolean") return bad(`${what} must be true or false.`);
  return x;
}
function oneOf<T extends string>(x: unknown, what: string, allowed: readonly T[], dflt: T): T {
  if (x === undefined) return dflt;
  if (typeof x !== "string" || !allowed.includes(x as T)) return bad(`${what} must be one of: ${allowed.join(", ")}.`);
  return x as T;
}
function arr(x: unknown, what: string, max: number): unknown[] {
  if (!Array.isArray(x)) return bad(`${what} must be a list.`);
  if (x.length > max) return bad(`${what} has too many entries (the limit is ${max}).`);
  return x;
}

function picture(x: unknown, what: string): Picture | undefined {
  if (x === undefined) return undefined;
  if (!isObj(x)) return bad(`${what} picture is not valid.`);
  return { width: int(x.width, "picture width", 1, 1, CARD_W * PICTURE_MAX_SCALE), height: int(x.height, "picture height", 1, 1, CARD_H * PICTURE_MAX_SCALE), data: str(x.data, "picture data", LIMITS.picture), description: str(x.description, "picture description", 500) };
}

function part(x: unknown, where: string, seen: Set<number>): Part {
  if (!isObj(x)) return bad(`A part on ${where} is not valid.`);
  const id = int(x.id, "part id", -1, 1, 1e9);
  if (id < 0) bad(`A part on ${where} has no id.`);
  if (seen.has(id)) bad(`Two objects share id ${id}.`);
  seen.add(id);
  const r = isObj(x.rect) ? x.rect : bad(`A part on ${where} has no position.`);
  const rect = { x: int(r.x, "x", 0, -2000, 2000), y: int(r.y, "y", 0, -2000, 2000), w: int(r.w, "width", 10, 1, 2000), h: int(r.h, "height", 10, 1, 2000) };
  const name = str(x.name, "part name", LIMITS.name);
  const kind = oneOf(x.kind, "part kind", ["button", "field", "graphic"] as const, "button");
  const base = { script: str(x.script, "script", LIMITS.script), visible: bool(x.visible, "visible", true), textFont: str(x.textFont, "font", 40, "pixel"), textSize: int(x.textSize, "text size", 12, 6, 48), textStyle: str(x.textStyle, "text style", 40, "plain") };
  if (kind === "button") {
    const b = makeButton(id, name, rect);
    return { ...b, ...base, style: oneOf(x.style, "button style", ["transparent", "opaque", "rectangle", "roundRect", "shadow", "checkBox", "radioButton"] as const, "roundRect"), enabled: bool(x.enabled, "enabled", true), autoHilite: bool(x.autoHilite, "autoHilite", true), hilite: bool(x.hilite, "hilite", false), family: int(x.family, "family", 0, 0, 15), showName: bool(x.showName, "showName", true), icon: str(x.icon, "icon", 40) };
  }
  if (kind === "field") {
    const f = makeField(id, name, rect);
    return { ...f, ...base, style: oneOf(x.style, "field style", ["transparent", "opaque", "rectangle", "shadow", "scrolling"] as const, "rectangle"), lockText: bool(x.lockText, "lockText", true), sharedText: bool(x.sharedText, "sharedText", false), text: str(x.text, "field text", LIMITS.text) };
  }
  const g = makeGraphic(id, oneOf(x.shape, "graphic shape", ["line", "rect", "roundRect", "oval"] as const, "rect"), rect);
  return { ...g, ...base, name, pattern: int(x.pattern, "pattern", 0, 0, 63) };
}

function parts(x: unknown, where: string, seen: Set<number>): Part[] {
  return arr(x ?? [], `The parts of ${where}`, LIMITS.parts).map((p) => part(p, where, seen));
}

/** Rebuild a stack from untrusted JSON. */
export function loadStack(data: unknown): LoadResult {
  try {
    if (!isObj(data)) return { ok: false, error: "This is not a Stackyard stack." };
    const fv = data.format;
    if (typeof fv !== "number" || !Number.isInteger(fv) || fv < 1) return { ok: false, error: "This is not a Stackyard stack (it has no format number)." };
    if (fv > FORMAT_VERSION) return { ok: false, error: `This stack was made with a newer version of Stackyard (format ${fv}). Update Stackyard to open it.` };
    const seen = new Set<number>();
    const used = (id: number, what: string) => {
      if (seen.has(id)) bad(`Two objects share id ${id} (${what}).`);
      seen.add(id);
    };
    const backgrounds: Background[] = arr(data.backgrounds, "backgrounds", LIMITS.backgrounds).map((b, i) => {
      if (!isObj(b)) return bad("A background is not valid.");
      const id = int(b.id, "background id", -1, 1, 1e9);
      if (id < 0) bad("A background has no id.");
      used(id, "background");
      const bg: Background = { id, name: str(b.name, "background name", LIMITS.name), script: str(b.script, "background script", LIMITS.script), parts: parts(b.parts, `background ${i + 1}`, seen) };
      const pic = picture(b.picture, "A background");
      if (pic) bg.picture = pic;
      return bg;
    });
    if (backgrounds.length === 0) return { ok: false, error: "A stack needs at least one background." };
    const cards: Card[] = arr(data.cards, "cards", LIMITS.cards).map((c, i) => {
      if (!isObj(c)) return bad("A card is not valid.");
      const id = int(c.id, "card id", -1, 1, 1e9);
      if (id < 0) bad("A card has no id.");
      used(id, "card");
      const bgId = int(c.background, "card background", -1, 1, 1e9);
      if (!backgrounds.some((b) => b.id === bgId)) bad(`Card ${i + 1} uses a background that doesn't exist.`);
      const ft = isObj(c.fieldText) ? c.fieldText : {};
      const fieldText: Record<string, string> = {};
      for (const k of Object.keys(ft)) fieldText[k] = str(ft[k], "field text", LIMITS.text);
      const card: Card = { id, name: str(c.name, "card name", LIMITS.name), script: str(c.script, "card script", LIMITS.script), background: bgId, parts: parts(c.parts, `card ${i + 1}`, seen), fieldText };
      const pic = picture(c.picture, "A card");
      if (pic) card.picture = pic;
      return card;
    });
    if (cards.length === 0) return { ok: false, error: "A stack needs at least one card." };
    const maxId = Math.max(...seen);
    const nextId = int(data.nextId, "nextId", maxId + 1, 1, 1e9);
    if (nextId <= maxId) return { ok: false, error: "The stack's id counter is behind its objects." };
    const stack: Stack = { format: fv, name: str(data.name, "stack name", LIMITS.name, "Untitled"), script: str(data.script, "stack script", LIMITS.script), backgrounds, cards, nextId };
    if (JSON.stringify(stack).length > MAX_STACK_BYTES) return { ok: false, error: "This stack is bigger than 5 MB, which is the most Stackyard allows." };
    return { ok: true, stack };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.message };
    return { ok: false, error: "This stack could not be read." };
  }
}

export function loadStackText(text: string): LoadResult {
  if (text.length > MAX_STACK_BYTES * 2) return { ok: false, error: "This file is too big to be a stack." };
  try {
    return loadStack(JSON.parse(text));
  } catch {
    return { ok: false, error: "This is not a Stackyard stack (it is not valid data)." };
  }
}

export function saveStackText(stack: Stack): string {
  return JSON.stringify(stack);
}
