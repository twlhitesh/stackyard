// A short text outline of a stack: structure and script sizes, no script bodies.
import type { Part, Stack } from "../src/model/types";
import { cardLabel } from "./resolve";

const MAX_CARDS = 60;

function scriptNote(script: string): string {
  if (!script.trim()) return "none";
  const lines = script.split("\n");
  const comment = lines.map((l) => l.trim()).find((l) => l.startsWith("--"));
  return `${lines.length} lines${comment ? `, first comment: "${comment.slice(0, 60)}"` : ""}`;
}

function partLine(p: Part, index: number): string {
  const kind = p.kind === "graphic" ? "shape" : p.kind;
  const r = p.rect;
  return `  ${kind} ${index + 1} ${p.name ? `"${p.name}"` : "(no name)"} at ${r.x},${r.y} size ${r.w}x${r.h}, script ${scriptNote(p.script)}${p.visible ? "" : ", hidden"}`;
}

export function outline(stack: Stack, onlyCardIndex?: number): string {
  const bg = stack.backgrounds[0]!;
  const out = [
    `Stack "${stack.name}" (${stack.cards.length} cards, ${stack.backgrounds.length} background${stack.backgrounds.length === 1 ? "" : "s"})`,
    `Stack script: ${scriptNote(stack.script)}`,
    `Background 1: script ${scriptNote(bg.script)}`,
    ...bg.parts.map((p, i) => partLine(p, i)),
  ];
  if (stack.backgrounds.length > 1) out.push("(Other backgrounds exist; the edit tools address only the first.)");
  const shown = onlyCardIndex === undefined ? stack.cards.slice(0, MAX_CARDS).map((c, i) => [c, i] as const) : [[stack.cards[onlyCardIndex]!, onlyCardIndex] as const];
  for (const [c, i] of shown) {
    out.push(`Card ${i + 1} "${cardLabel(c, i)}": script ${scriptNote(c.script)}${c.picture ? " (has a picture)" : ""}`);
    out.push(...c.parts.map((p, j) => partLine(p, j)));
  }
  if (onlyCardIndex === undefined && stack.cards.length > MAX_CARDS) out.push(`... and ${stack.cards.length - MAX_CARDS} more cards. Use the card input to see one.`);
  return out.join("\n");
}
