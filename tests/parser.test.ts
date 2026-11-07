import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parseScript } from "../src/interpreter/parser";
import { formatScript } from "../src/interpreter/formatter";

const SAMPLE = `on mouseUp
-- go to the next card
go to next card
end mouseUp

on openCard
  put 0 into score
repeat with i = 1 to 3
add i to score
if score > 3 then
put "big" into field "Note"
else if score = 2 then
beep
else
put "small" into field "Note"
end if
end repeat
end openCard`;

describe("parser", () => {
  it("parses a typical script", () => {
    const r = parseScript(SAMPLE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.script.handlers.map((h) => h.name)).toEqual(["mouseUp", "openCard"]);
  });

  it("is case-insensitive for keywords", () => {
    expect(parseScript("ON mouseUp\nGO TO NEXT CARD\nEND mouseUp").ok).toBe(true);
  });

  it("reports a missing end in plain English with a line", () => {
    const r = parseScript("on mouseUp\n  beep");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]!.line).toBe(1);
      expect(r.errors[0]!.message).toContain("I expected `end mouseUp`");
    }
  });

  it("reports a wrong end name", () => {
    const r = parseScript("on mouseUp\n  beep\nend mouseDown");
    expect(r.ok).toBe(false);
  });

  it("accepts one-line if/else and continuation lines", () => {
    const r = parseScript('on mouseUp\n  if 1 = 1 then beep else put "x" into y\n  put "a" & ¬\n  "b" into z\nend mouseUp');
    expect(r.ok).toBe(true);
  });

  it("rejects scripts longer than 30000 characters", () => {
    const r = parseScript("x".repeat(30001));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]!.message).toContain("30,000");
  });

  it("never throws and is fast on arbitrary text (1.6)", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 400 }), (s) => {
        const t0 = Date.now();
        const r = parseScript(s);
        expect(typeof r.ok).toBe("boolean");
        expect(Date.now() - t0).toBeLessThan(1000);
      }),
      { numRuns: 300 },
    );
  });
});

describe("formatter", () => {
  it("indents blocks by two spaces", () => {
    const r = formatScript(SAMPLE);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.text).toContain("\n  go to next card");
      expect(r.text).toContain("\n      put \"big\" into field \"Note\"");
      expect(r.text).toContain("\n    else if score = 2 then");
      expect(r.text).toContain("\n    end if");
    }
  });

  it("leaves broken scripts unchanged and returns errors (2.5)", () => {
    const r = formatScript("on mouseUp\nbeep");
    expect(r.ok).toBe(false);
  });

  it("is idempotent and keeps the tree (2.3, 2.4)", () => {
    const lines = ["beep", "go to next card", 'put "x" into y', "add 1 to n", "-- a note"];
    const body = fc.array(fc.constantFrom(...lines), { maxLength: 8 });
    const pad = fc.constantFrom("", " ", "    ", "\t");
    fc.assert(
      fc.property(body, pad, (ls, p) => {
        const src = `on mouseUp\n${ls.map((l) => p + l).join("\n")}\nend mouseUp`;
        const f1 = formatScript(src);
        expect(f1.ok).toBe(true);
        if (!f1.ok) return;
        const f2 = formatScript(f1.text);
        expect(f2.ok && f2.text).toBe(f1.text);
        const a = parseScript(src);
        const b = parseScript(f1.text);
        expect(a.ok && b.ok).toBe(true);
        if (a.ok && b.ok) expect(b.script.handlers).toEqual(a.script.handlers);
      }),
      { numRuns: 100 },
    );
  });
});
