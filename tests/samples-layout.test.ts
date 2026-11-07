import { describe, expect, it } from "vitest";
import { CARD_H, CARD_W } from "../src/model/types";
import { SAMPLES } from "../src/samples";

// Found by looking at the screenshots: the Haunted House "Library" button sat on top of the "In your bag:" label.
// No two visible parts of a sample card (its own parts and its background's parts) may overlap, and all must be on the card.
describe("sample stacks are laid out cleanly", () => {
  for (const sample of SAMPLES) {
    it(`${sample.name}: nothing overlaps and nothing hangs off the card`, () => {
      const stack = sample.build();
      const problems: string[] = [];
      for (const card of stack.cards) {
        const bg = stack.backgrounds.find((b) => b.id === card.background);
        const parts = [...(bg?.parts ?? []).map((p) => ({ p, where: "background" })), ...card.parts.map((p) => ({ p, where: "card" }))].filter((x) => x.p.visible && x.p.kind !== "graphic");
        for (const { p } of parts) {
          const r = p.rect;
          if (r.x < 0 || r.y < 0 || r.x + r.w > CARD_W || r.y + r.h > CARD_H) problems.push(`${card.name}: ${p.name} is not fully on the card`);
        }
        for (let i = 0; i < parts.length; i++) {
          for (let j = i + 1; j < parts.length; j++) {
            const a = parts[i]!.p.rect;
            const b = parts[j]!.p.rect;
            const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
            if (overlap) problems.push(`${card.name}: ${parts[i]!.p.name} overlaps ${parts[j]!.p.name}`);
          }
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
