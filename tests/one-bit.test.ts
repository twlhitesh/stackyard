import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The look is 1-bit: black and white only, grays are dither patterns (steering: product.md).
// This scans the source of every style a person can see. The browser test e2e/one-bit.spec.ts checks the drawn result.
const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const appFiles = fs.readdirSync(path.join(root, "src/app")).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => `src/app/${f}`);
const styleFiles = ["src/app/styles.css", "src/player/player.css", "index.html"];

/** Every color word a style could use, other than black, white and "nothing". */
function otherColors(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/#([0-9a-fA-F]{3,8})\b/g)) {
    const hex = m[1]!.toLowerCase();
    // %23 in a data URL is a "#" too; plain hex colors must be exactly black or white
    if (!["000", "000000", "fff", "ffffff"].includes(hex)) found.push(m[0]);
  }
  for (const m of text.matchAll(/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/g)) found.push(m[0]);
  for (const m of text.matchAll(/(?:color|background|border|outline|fill|stroke|shadow)[a-z-]*\s*:[^;{}]*/g)) {
    for (const w of m[0].toLowerCase().matchAll(/\b(red|green|blue|gr[ae]y|silver|yellow|orange|purple|pink|brown|navy|teal|cyan|magenta|lime|maroon|olive|aqua|gold)\b/g)) found.push(w[0]);
  }
  return found;
}

describe("the 1-bit look", () => {
  it("uses only black and white in the style sheets", () => {
    for (const f of styleFiles) expect(otherColors(read(f)), f).toEqual([]);
  });

  it("uses only black and white in inline styles and canvas code", () => {
    // the word "gray" is allowed as a variable name in the picture code, so only quoted color strings are checked there
    for (const f of appFiles.filter((x) => x.endsWith(".tsx") || x.endsWith(".ts"))) {
      const quoted = [...read(f).matchAll(/["'`](#[0-9a-fA-F]{3,8}|rgba?\([^"'`]*|hsla?\([^"'`]*)["'`]/g)].map((m) => m[1]!);
      expect(quoted.filter((c) => !["#000", "#fff", "#000000", "#ffffff"].includes(c.toLowerCase())), f).toEqual([]);
    }
  });

  it("never blends to gray with opacity or filters", () => {
    for (const f of appFiles) {
      const text = read(f).replace(/@keyframes fx-dissolve[^\n]*/g, ""); // the dissolve transition is a short, stepped animation
      expect(text.match(/\bopacity\s*:\s*0?\.\d+/g) ?? [], f).toEqual([]);
      expect(text.match(/\bfilter\s*:\s*(?!none)/g) ?? [], f).toEqual([]);
    }
  });

  it("keeps letters apart: the pixel font's fi and fl ligatures look like an 'A' (Aelds, Aickers)", () => {
    const css = read("src/app/styles.css");
    expect(css).toMatch(/body\s*\{[^}]*font-variant-ligatures:\s*none/);
    expect(css).toMatch(/button, input, textarea, select \{[^}]*font-variant-ligatures:\s*none/);
  });

  it("restyles what the browser would draw in gray or blue: selection, scroll bars, hints, check boxes, sliders", () => {
    const css = read("src/app/styles.css");
    expect(css).toMatch(/::selection\s*\{[^}]*background:\s*var\(--ink\)/);
    expect(css).toMatch(/scrollbar-color:\s*var\(--ink\) var\(--paper\)/);
    expect(css).toMatch(/::placeholder\s*\{[^}]*color:\s*var\(--ink\)[^}]*opacity:\s*1/);
    expect(css).toMatch(/input\[type="checkbox"\][^{]*\{[^}]*appearance:\s*none/);
    expect(css).toMatch(/input\[type="range"\]\s*\{[^}]*appearance:\s*none/);
  });

  it("loads nothing from another origin", () => {
    for (const f of [...styleFiles, "src/app/App.tsx"]) {
      const urls = [...read(f).matchAll(/https?:\/\/[^\s"')]+/g)].map((m) => m[0]).filter((u) => !u.startsWith("http://www.w3.org/2000/svg"));
      expect(urls, f).toEqual([]);
    }
  });

  it("draws a disabled button as dithered words, not as words on a gray block", () => {
    const css = read("src/app/styles.css");
    for (const sel of [".push:disabled", ".btn:disabled"]) {
      const rule = css.split("\n").find((l) => l.startsWith(sel));
      expect(rule, sel).toBeDefined();
      expect(rule).toContain("background-clip: text");
      expect(rule).toContain("color: transparent");
    }
  });
});
