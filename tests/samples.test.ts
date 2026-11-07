import { describe, expect, it } from "vitest";
import { SAMPLES } from "../src/samples";
import { validateStack } from "../src/validator/validate";
import { loadStack, saveStackText } from "../src/model/schema";

describe("sample stacks (27.3)", () => {
  for (const sample of SAMPLES) {
    it(`${sample.name} passes the Validator`, async () => {
      const stack = sample.build();
      const r = await validateStack(stack, { aiLimits: false });
      expect(r.issues).toEqual([]);
    });

    it(`${sample.name} saves and loads unchanged`, () => {
      const stack = sample.build();
      const back = loadStack(JSON.parse(saveStackText(stack)));
      expect(back.ok).toBe(true);
      if (back.ok) expect(back.stack).toEqual(stack);
    });
  }

  it("Haunted House has at least 8 cards (27.1)", () => {
    expect(SAMPLES.find((s) => s.key === "haunted")!.build().cards.length).toBeGreaterThanOrEqual(8);
  });

  it("every sample script starts each handler with a comment", async () => {
    for (const sample of SAMPLES) {
      const r = await validateStack(sample.build(), { aiLimits: true, dryRun: false });
      const style = r.issues.filter((i) => i.kind === "style");
      expect(style, sample.name).toEqual([]);
    }
  });
});
