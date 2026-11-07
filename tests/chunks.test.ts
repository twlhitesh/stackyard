import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { countChunks, getChunk, putChunk } from "../src/interpreter/chunks";
import type { ChunkType } from "../src/interpreter/ast";

const text = fc.string({ maxLength: 40 });

/** A value that is one single chunk of the given type. */
function singleChunk(type: ChunkType, delim: string): fc.Arbitrary<string> {
  const bad = type === "char" ? /^$/ : type === "word" ? /\s/ : type === "item" ? new RegExp(delim.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : /\n/;
  const base = fc.string({ minLength: 1, maxLength: 6 }).filter((s) => !bad.test(s));
  return type === "char" ? fc.string({ minLength: 1, maxLength: 1 }) : type === "item" ? base.filter((s) => s === s.trim()) : base;
}

describe("chunk laws (5.6)", () => {
  for (const type of ["char", "word", "item", "line"] as ChunkType[]) {
    it(`putting a single ${type} into ${type} n and reading it back returns it`, () => {
      fc.assert(
        fc.property(text, singleChunk(type, ","), fc.nat(5), (t, v, k) => {
          const n = countChunks(t, type);
          if (n === 0) return;
          const i = (k % n) + 1;
          const after = putChunk(t, type, i, i, v, "into");
          expect(getChunk(after, type, i, i)).toBe(v);
          expect(countChunks(after, type)).toBe(n);
        }),
        { numRuns: 200 },
      );
    });
  }

  it("putting past the end creates the chunk", () => {
    expect(getChunk(putChunk("a,b", "item", 4, 4, "z", "into"), "item", 4, 4)).toBe("z");
    expect(putChunk("", "line", 3, 3, "x", "into")).toBe("\n\nx");
  });
});

describe("item joining (5.7)", () => {
  it("joining all items with the delimiter gives the text back", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), fc.constantFrom(",", ";", "|"), (t, d) => {
        const n = countChunks(t, "item", d);
        const items: string[] = [];
        for (let i = 1; i <= n; i++) items.push(getChunk(t, "item", i, i, d));
        expect(items.join(d)).toBe(t);
      }),
      { numRuns: 200 },
    );
  });
});
