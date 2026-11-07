// The "How Stackyard Was Built" sample must not name a file that is not in the repository (Requirement 34.1).
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HeadlessHost } from "../src/interpreter/host";
import { Runner } from "../src/interpreter/runner";
import { SAMPLES } from "../src/samples";
import { howStackyardWasBuilt } from "../src/samples/howBuilt";
import { validateStack } from "../src/validator/validate";

const root = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

/** Every piece of text on a card a person can read, plus the scripts, where notes also live. */
function cardTexts(stack: ReturnType<typeof howStackyardWasBuilt>) {
  return stack.cards.map((card) => ({
    card,
    texts: card.parts.flatMap((p) => (p.kind === "field" ? [p.text] : p.kind === "button" ? [p.script] : [])),
    files: card.parts.filter((p) => p.kind === "field" && p.name === "Files").flatMap((p) => (p.kind === "field" ? p.text.split("\n") : [])),
  }));
}

const PATH_WORDS = /(?:\.kiro|\.github|src|tests|docs|mcp|api|e2e|scripts)\/[A-Za-z0-9_.\-/]+|\bREADME\.md\b/g;

describe("How Stackyard Was Built (34)", () => {
  const stack = howStackyardWasBuilt();

  it("is in the sample list and passes the Validator", async () => {
    expect(SAMPLES.some((s) => s.name === "How Stackyard Was Built")).toBe(true);
    expect((await validateStack(stack, { aiLimits: false })).issues).toEqual([]);
  });

  it("has a Files list on every card, and every line is `File: path` for a file that exists", () => {
    for (const { card, files } of cardTexts(stack)) {
      expect(files.length, `card ${card.name} has no File lines`).toBeGreaterThan(0);
      for (const line of files) {
        const m = /^File: (\S+)$/.exec(line);
        expect(m, `bad Files line on card ${card.name}: ${line}`).not.toBeNull();
        expect(existsSync(path.join(root, m![1]!)), `${card.name} names ${m![1]}, which is not in the repository`).toBe(true);
      }
    }
  });

  it("names no other repository path anywhere in its text or scripts unless that path exists", () => {
    for (const { card, texts } of cardTexts(stack)) {
      for (const t of texts) {
        for (const raw of t.match(PATH_WORDS) ?? []) {
          const p = raw.replace(/[.,;:)]+$/, "");
          expect(existsSync(path.join(root, p)), `${card.name} mentions ${p}, which is not in the repository`).toBe(true);
        }
      }
    }
  });

  it("each Show note button shows its note and a second click hides it", async () => {
    for (const card of stack.cards) {
      const note = card.parts.find((p) => p.kind === "field" && p.name === "Note")!;
      const button = card.parts.find((p) => p.kind === "button" && p.name === "Show note")!;
      const runner = new Runner(stack, new HeadlessHost(), card.id);
      const ref = { part: note, layer: "card" as const, owner: card.id };
      await runner.run("mouseUp", { type: "part", id: button.id, layer: "card", owner: card.id });
      expect(runner.fieldText(card, ref).length, card.name).toBeGreaterThan(10);
      await runner.run("mouseUp", { type: "part", id: button.id, layer: "card", owner: card.id });
      expect(runner.fieldText(card, ref), card.name).toBe("");
    }
  });
});
