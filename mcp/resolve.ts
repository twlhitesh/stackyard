// Find cards, parts and objects by name, with plain-English "not found" messages.
// The rules match src/ai/changes.ts: case-insensitive name first, then `card N` / `part N`.
import type { Card, ObjectRef, Part, Stack } from "../src/model/types";
import { ToolFail } from "./errors";
import type { ObjectInputT } from "./schemas";

export const cardLabel = (c: Card, i: number): string => c.name || `Card ${i + 1}`;

export function findCard(stack: Stack, ref: string): { card: Card; index: number } {
  const byName = stack.cards.findIndex((c) => c.name.toLowerCase() === ref.toLowerCase());
  const m = /^card (\d+)$/i.exec(ref.trim());
  const index = byName >= 0 ? byName : m ? Number(m[1]) - 1 : -1;
  const card = stack.cards[index];
  if (!card) throw new ToolFail(`There is no card called "${ref}". The cards are: ${stack.cards.map((c, i) => `"${cardLabel(c, i)}"`).join(", ")}.`);
  return { card, index };
}

function pick(parts: Part[], ref: string): Part | undefined {
  const m = /^part (\d+)$/i.exec(ref.trim());
  return parts.find((p) => p.name.toLowerCase() === ref.toLowerCase()) ?? (m ? parts[Number(m[1]) - 1] : undefined);
}

export interface FoundPart {
  part: Part;
  layer: "card" | "background";
  owner: number;
}

/** A part on the card itself, or else on the card's background. */
export function findPartOnCard(stack: Stack, card: Card, ref: string): FoundPart {
  const own = pick(card.parts, ref);
  if (own) return { part: own, layer: "card", owner: card.id };
  const bg = stack.backgrounds.find((b) => b.id === card.background) ?? stack.backgrounds[0]!;
  const shared = pick(bg.parts, ref);
  if (shared) return { part: shared, layer: "background", owner: bg.id };
  const names = [...card.parts, ...bg.parts].map((p) => `"${p.name || p.kind}"`).join(", ") || "(none)";
  throw new ToolFail(`There is no part called "${ref}" on card "${card.name || "this card"}" or its background. The parts are: ${names}.`);
}

/** The card a Run should start on, and the object a message goes to. */
export function resolveTarget(stack: Stack, o: ObjectInputT | undefined, startCard: string | undefined): { startCardId: number; ref: ObjectRef } {
  const first = stack.cards[0]!;
  const start = startCard ? findCard(stack, startCard).card : first;
  if (!o) return { startCardId: start.id, ref: { type: "card", id: start.id } };
  if (o.kind === "stack") return { startCardId: start.id, ref: { type: "stack" } };
  if (o.kind === "background") return { startCardId: start.id, ref: { type: "background", id: stack.backgrounds.find((b) => b.id === start.background)?.id ?? stack.backgrounds[0]!.id } };
  if (o.kind === "card") {
    const card = findCard(stack, o.card).card;
    return { startCardId: startCard ? start.id : card.id, ref: { type: "card", id: card.id } };
  }
  if (o.card.toLowerCase() === "background") {
    const bg = stack.backgrounds[0]!;
    const part = pick(bg.parts, o.part);
    if (!part) throw new ToolFail(`There is no part called "${o.part}" on the background. The parts are: ${bg.parts.map((p) => `"${p.name || p.kind}"`).join(", ") || "(none)"}.`);
    return { startCardId: start.id, ref: { type: "part", id: part.id, layer: "background", owner: bg.id } };
  }
  const card = findCard(stack, o.card).card;
  const found = findPartOnCard(stack, card, o.part);
  return { startCardId: startCard ? start.id : card.id, ref: { type: "part", id: found.part.id, layer: found.layer, owner: found.owner } };
}
