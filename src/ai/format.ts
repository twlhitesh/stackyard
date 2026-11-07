// The format the AI reads and writes, and how it becomes a Stack. Names, not ids, so a model can use it.

import { CARD_H, CARD_W, allocId, makeButton, makeField, makeGraphic, type Background, type Card, type Part, type Stack } from "../model/types";

export class AiFormatError extends Error {}

type J = Record<string, unknown>;
const isObj = (x: unknown): x is J => typeof x === "object" && x !== null && !Array.isArray(x);
const bad = (m: string): never => {
  throw new AiFormatError(m);
};
const text = (x: unknown, max: number, what: string, dflt = ""): string => {
  if (x === undefined || x === null) return dflt;
  if (typeof x !== "string") return bad(`${what} must be text.`);
  return x.length > max ? bad(`${what} is too long.`) : x;
};
const num = (x: unknown, dflt: number): number => (typeof x === "number" && Number.isFinite(x) ? Math.round(x) : dflt);

const BUTTON_STYLES = ["transparent", "opaque", "rectangle", "roundRect", "shadow", "checkBox", "radioButton"];
const FIELD_STYLES = ["transparent", "opaque", "rectangle", "shadow", "scrolling"];
const SHAPES = ["line", "rect", "roundRect", "oval"];

/** Build a part from the AI's description. Positions are kept inside the card. */
export function partFromAi(raw: unknown, stack: Stack, where: string, layer: "card" | "background"): Part {
  if (!isObj(raw)) return bad(`A part on ${where} is not an object.`);
  const type = raw.type;
  const w = Math.max(8, Math.min(CARD_W, num(raw.w, type === "field" ? 200 : 100)));
  const h = Math.max(8, Math.min(CARD_H, num(raw.h, type === "field" ? 50 : 30)));
  const x = Math.max(0, Math.min(CARD_W - w, num(raw.x, 20)));
  const y = Math.max(0, Math.min(CARD_H - h, num(raw.y, 20)));
  const name = text(raw.name, 100, "A part name");
  const rect = { x, y, w, h };
  const id = allocId(stack);
  if (type === "button") {
    const b = makeButton(id, name, rect, text(raw.script, 30000, `The script of button "${name}"`));
    const style = text(raw.style, 20, "A button style", "roundRect");
    if (!BUTTON_STYLES.includes(style)) bad(`Button "${name}" has an unknown style "${style}". Use one of: ${BUTTON_STYLES.join(", ")}.`);
    b.style = style as typeof b.style;
    b.showName = raw.showName !== false;
    b.visible = raw.visible !== false;
    b.textSize = Math.max(6, Math.min(48, num(raw.size, 13)));
    if (raw.family !== undefined) b.family = Math.max(0, Math.min(15, num(raw.family, 0)));
    return b;
  }
  if (type === "field") {
    const f = makeField(id, name, rect, text(raw.text, 20000, `The text of field "${name}"`));
    const style = text(raw.style, 20, "A field style", "rectangle");
    if (!FIELD_STYLES.includes(style)) bad(`Field "${name}" has an unknown style "${style}". Use one of: ${FIELD_STYLES.join(", ")}.`);
    f.style = style as typeof f.style;
    f.lockText = raw.locked !== false;
    f.textSize = Math.max(6, Math.min(48, num(raw.size, 14)));
    f.visible = raw.visible !== false;
    f.sharedText = layer === "background" ? raw.shared !== false : false;
    f.script = text(raw.script, 30000, `The script of field "${name}"`);
    return f;
  }
  if (type === "shape" || type === "graphic") {
    const shape = text(raw.shape, 20, "A shape", "rect");
    if (!SHAPES.includes(shape)) bad(`A shape on ${where} has an unknown kind "${shape}". Use one of: ${SHAPES.join(", ")}.`);
    return makeGraphic(id, shape as "rect", rect);
  }
  return bad(`A part on ${where} has the type ${JSON.stringify(type)}. The type must be "button", "field" or "shape".`);
}

function cardFromAi(raw: unknown, stack: Stack, index: number, bgId: number): Card {
  if (!isObj(raw)) return bad(`Card ${index + 1} is not an object.`);
  const name = text(raw.name, 100, `The name of card ${index + 1}`);
  const where = name ? `card "${name}"` : `card ${index + 1}`;
  const card: Card = { id: allocId(stack), name, script: text(raw.script, 30000, `The script of ${where}`), background: bgId, parts: [], fieldText: {} };
  const parts = raw.parts === undefined ? [] : Array.isArray(raw.parts) ? raw.parts : bad(`The parts of ${where} must be a list.`);
  for (const p of parts) card.parts.push(partFromAi(p, stack, where, "card"));
  return card;
}

/** A whole new stack from the AI's answer to "create". */
export function stackFromAi(raw: unknown): Stack {
  if (!isObj(raw)) return bad("The answer must be one JSON object with a name and a list of cards.");
  const stack: Stack = { format: 1, name: text(raw.name, 100, "The stack name", "Untitled") || "Untitled", script: text(raw.script, 30000, "The stack script"), backgrounds: [], cards: [], nextId: 1 };
  const bg: Background = { id: allocId(stack), name: "", script: "", parts: [] };
  stack.backgrounds.push(bg);
  if (raw.background !== undefined) {
    if (!isObj(raw.background)) bad("The background must be an object with a list of parts.");
    const b = raw.background as J;
    bg.script = text(b.script, 30000, "The background script");
    const parts = b.parts === undefined ? [] : Array.isArray(b.parts) ? b.parts : bad("The background parts must be a list.");
    for (const p of parts) bg.parts.push(partFromAi(p, stack, "the background", "background"));
  }
  if (!Array.isArray(raw.cards) || raw.cards.length === 0) bad("The answer needs a list called \"cards\" with at least one card.");
  (raw.cards as unknown[]).forEach((c, i) => stack.cards.push(cardFromAi(c, stack, i, bg.id)));
  return stack;
}

// ---------- reading a stack back into the AI format ----------
function partToAi(p: Part): J {
  const base: J = { name: p.name, x: p.rect.x, y: p.rect.y, w: p.rect.w, h: p.rect.h };
  if (p.kind === "button") return { type: "button", ...base, style: p.style, ...(p.visible ? {} : { visible: false }), ...(p.script ? { script: p.script } : {}) };
  if (p.kind === "field") return { type: "field", ...base, text: p.text, style: p.style, locked: p.lockText, size: p.textSize, ...(p.script ? { script: p.script } : {}) };
  return { type: "shape", shape: p.shape, ...base };
}

/** The stack as the AI sees it: no pictures, no ids. */
export function stackToAi(stack: Stack): J {
  const bg = stack.backgrounds[0]!;
  return {
    name: stack.name,
    ...(stack.script ? { script: stack.script } : {}),
    background: { ...(bg.script ? { script: bg.script } : {}), parts: bg.parts.map((p) => ({ ...partToAi(p), ...(p.kind === "field" ? { shared: p.sharedText } : {}) })) },
    cards: stack.cards.map((c, i) => ({
      name: c.name || `Card ${i + 1}`,
      ...(c.script ? { script: c.script } : {}),
      parts: c.parts.map(partToAi),
    })),
  };
}
