// Change sets: what the AI asks to change in an open stack, and a readable list of what changed.

import { allocId, type Card, type Part, type Stack } from "../model/types.js";
import { AiFormatError, partFromAi } from "./format.js";

type J = Record<string, unknown>;
const isObj = (x: unknown): x is J => typeof x === "object" && x !== null && !Array.isArray(x);
const bad = (m: string): never => {
  throw new AiFormatError(m);
};

export interface ChangeEntry {
  kind: "added" | "changed" | "removed";
  what: string; // e.g. button "Next" on card "Start"
  cardId?: number;
  partId?: number;
  oldScript?: string;
  newScript?: string;
  oldText?: string;
  newText?: string;
}

export interface ChangeResult {
  stack: Stack;
  summary: string;
  entries: ChangeEntry[];
  /** field texts that changed, so the author can see them (Requirement 19.6) */
  textChanges: ChangeEntry[];
}

export const MAX_OPS = 60;

function findCard(stack: Stack, ref: unknown): Card {
  if (typeof ref !== "string") return bad("An operation needs a card name.");
  const byName = stack.cards.find((c) => c.name.toLowerCase() === ref.toLowerCase());
  if (byName) return byName;
  const m = /^card (\d+)$/i.exec(ref.trim());
  const byNum = m ? stack.cards[Number(m[1]) - 1] : undefined;
  return byNum ?? bad(`There is no card called "${ref}". The cards are: ${stack.cards.map((c, i) => `"${c.name || `Card ${i + 1}`}"`).join(", ")}.`);
}

function holderOf(stack: Stack, ref: unknown): { parts: Part[]; label: string; card?: Card } {
  if (ref === "background") return { parts: stack.backgrounds[0]!.parts, label: "the background" };
  const card = findCard(stack, ref);
  return { parts: card.parts, label: card.name ? `card "${card.name}"` : `card ${stack.cards.indexOf(card) + 1}`, card };
}

function findPart(parts: Part[], ref: unknown, label: string): Part {
  if (typeof ref !== "string") return bad(`An operation on ${label} needs a part name.`);
  const found = parts.find((p) => p.name.toLowerCase() === ref.toLowerCase());
  if (found) return found;
  const m = /^part (\d+)$/i.exec(ref.trim());
  return (m ? parts[Number(m[1]) - 1] : undefined) ?? bad(`There is no part called "${ref}" on ${label}. The parts are: ${parts.map((p) => `"${p.name || p.kind}"`).join(", ") || "(none)"}.`);
}

const describe = (p: Part, label: string) => `${p.kind === "graphic" ? "shape" : p.kind} ${p.name ? `"${p.name}"` : `id ${p.id}`} on ${label}`;

/** Apply the AI's operations to a copy of the stack. Throws AiFormatError if something does not make sense. */
export function applyChanges(original: Stack, raw: unknown): ChangeResult {
  if (!isObj(raw) || !Array.isArray(raw.ops)) return bad('The answer must be one JSON object with an "ops" list.');
  if (raw.ops.length === 0) return bad("The answer has no operations, so nothing would change.");
  if (raw.ops.length > MAX_OPS) return bad(`The answer has ${raw.ops.length} operations, but the limit is ${MAX_OPS}.`);
  const stack: Stack = structuredClone(original);
  const entries: ChangeEntry[] = [];
  const textChanges: ChangeEntry[] = [];

  for (const [i, op] of raw.ops.entries()) {
    if (!isObj(op)) bad(`Operation ${i + 1} is not an object.`);
    const o = op as J;
    switch (o.op) {
      case "addCard": {
        if (!isObj(o.card)) bad(`Operation ${i + 1} (addCard) needs a "card" object.`);
        const c = o.card as J;
        const card: Card = { id: allocId(stack), name: typeof c.name === "string" ? c.name.slice(0, 100) : "", script: typeof c.script === "string" ? c.script : "", background: stack.backgrounds[0]!.id, parts: [], fieldText: {} };
        const label = card.name ? `card "${card.name}"` : "the new card";
        for (const p of Array.isArray(c.parts) ? c.parts : []) card.parts.push(partFromAi(p, stack, label, "card"));
        const after = o.after !== undefined ? stack.cards.indexOf(findCard(stack, o.after)) : stack.cards.length - 1;
        stack.cards.splice(after + 1, 0, card);
        entries.push({ kind: "added", what: label, cardId: card.id, newScript: card.script });
        for (const p of card.parts) entries.push({ kind: "added", what: describe(p, label), cardId: card.id, partId: p.id, newScript: p.script });
        break;
      }
      case "removeCard": {
        const card = findCard(stack, o.card);
        if (stack.cards.length <= 1) bad("A stack needs at least one card, so the last card can't be removed.");
        stack.cards.splice(stack.cards.indexOf(card), 1);
        entries.push({ kind: "removed", what: card.name ? `card "${card.name}"` : "a card", oldScript: card.script });
        break;
      }
      case "addPart": {
        const h = holderOf(stack, o.card);
        const p = partFromAi(o.part, stack, h.label, h.card ? "card" : "background");
        h.parts.push(p);
        entries.push({ kind: "added", what: describe(p, h.label), cardId: h.card?.id, partId: p.id, newScript: p.script });
        break;
      }
      case "removePart": {
        const h = holderOf(stack, o.card);
        const p = findPart(h.parts, o.part, h.label);
        h.parts.splice(h.parts.indexOf(p), 1);
        entries.push({ kind: "removed", what: describe(p, h.label), cardId: h.card?.id, oldScript: p.script });
        break;
      }
      case "updatePart": {
        const h = holderOf(stack, o.card);
        const p = findPart(h.parts, o.part, h.label);
        if (!isObj(o.set)) bad(`Operation ${i + 1} (updatePart) needs a "set" object.`);
        const set = o.set as J;
        const before = { script: p.script, text: p.kind === "field" ? p.text : "" };
        for (const [k, v] of Object.entries(set)) {
          if (k === "x" || k === "y" || k === "w" || k === "h") {
            if (typeof v !== "number") bad(`"${k}" must be a number.`);
            p.rect[k] = Math.round(v as number);
          } else if (k === "name" && typeof v === "string") p.name = v.slice(0, 100);
          else if (k === "script" && typeof v === "string") p.script = v;
          else if (k === "visible" && typeof v === "boolean") p.visible = v;
          else if (k === "text" && typeof v === "string" && p.kind === "field") p.text = v;
          else if (k === "size" && typeof v === "number") p.textSize = Math.max(6, Math.min(48, Math.round(v)));
          else bad(`I can't set "${k}" on ${describe(p, h.label)}. You can set x, y, w, h, name, script, visible, size, and text (fields only).`);
        }
        const e: ChangeEntry = { kind: "changed", what: describe(p, h.label), cardId: h.card?.id, partId: p.id, oldScript: before.script, newScript: p.script };
        entries.push(e);
        if (p.kind === "field" && p.text !== before.text) textChanges.push({ ...e, oldText: before.text, newText: p.text });
        break;
      }
      case "updateScript": {
        const t = isObj(o.target) ? (o.target as J) : bad(`Operation ${i + 1} (updateScript) needs a "target".`);
        if (typeof o.script !== "string") bad(`Operation ${i + 1} (updateScript) needs a "script" text.`);
        const script = o.script as string;
        if (t.stack === true) {
          entries.push({ kind: "changed", what: "the stack script", oldScript: stack.script, newScript: script });
          stack.script = script;
        } else if (t.background === true) {
          const bg = stack.backgrounds[0]!;
          entries.push({ kind: "changed", what: "the background script", oldScript: bg.script, newScript: script });
          bg.script = script;
        } else if (t.part !== undefined) {
          const h = holderOf(stack, t.card);
          const p = findPart(h.parts, t.part, h.label);
          entries.push({ kind: "changed", what: describe(p, h.label), cardId: h.card?.id, partId: p.id, oldScript: p.script, newScript: script });
          p.script = script;
        } else {
          const card = findCard(stack, t.card);
          entries.push({ kind: "changed", what: card.name ? `card "${card.name}"` : "a card", cardId: card.id, oldScript: card.script, newScript: script });
          card.script = script;
        }
        break;
      }
      case "setText": {
        const h = holderOf(stack, o.card);
        const p = findPart(h.parts, o.part, h.label);
        if (p.kind !== "field") bad(`${describe(p, h.label)} is not a field, so it has no text to set.`);
        if (typeof o.text !== "string") bad(`Operation ${i + 1} (setText) needs "text".`);
        const e: ChangeEntry = { kind: "changed", what: describe(p, h.label), cardId: h.card?.id, partId: p.id, oldText: p.kind === "field" ? p.text : "", newText: o.text as string };
        if (p.kind === "field") p.text = o.text as string;
        entries.push(e);
        textChanges.push(e);
        break;
      }
      default:
        bad(`Operation ${i + 1} has the kind ${JSON.stringify(o.op)}. The kinds are addCard, removeCard, addPart, removePart, updatePart, updateScript and setText.`);
    }
  }
  return { stack, summary: typeof raw.summary === "string" ? raw.summary.slice(0, 300) : "", entries, textChanges };
}
