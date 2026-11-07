import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PALETTE } from "../src/app/palette";

// Cards stay 1-bit: everything a stack can draw is pure black and white, grays are dither patterns.
// The app frame around the cards (menus, windows, the desk) uses only the Stackyard palette.
// This scans the sources. The browser test e2e/one-bit.spec.ts checks the drawn result.
const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const appFiles = fs.readdirSync(path.join(root, "src/app")).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => `src/app/${f}`);
const styleFiles = ["src/app/styles.css", "src/player/player.css", "index.html"];
const css = read("src/app/styles.css");

const allowedHex = new Set(Object.values(PALETTE).map((h) => h.toLowerCase().slice(1)));
const isPaletteHex = (hex: string) => {
  const h = hex.toLowerCase();
  if (["000", "fff"].includes(h)) return true;
  return allowedHex.has(h) || (h.length === 8 && allowedHex.has(h.slice(0, 6)));
};

/** Colors in a style sheet that are not in the palette. */
function offPalette(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/#([0-9a-fA-F]{3,8})\b/g)) if (!isPaletteHex(m[1]!)) found.push(m[0]);
  for (const m of text.matchAll(/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/g)) found.push(m[0]);
  for (const m of text.matchAll(/(?:color|background|border|outline|fill|stroke|shadow)[a-z-]*\s*:[^;{}]*/g)) {
    for (const w of m[0].toLowerCase().matchAll(/\b(red|green|blue|gr[ae]y|silver|yellow|orange|purple|pink|brown|navy|teal|cyan|magenta|lime|maroon|olive|aqua|gold)\b/g)) found.push(w[0]);
  }
  return found;
}

/** The style rules that draw what is inside a card: parts, card pictures, author handles. */
function cardRules(): string[] {
  return css.split("\n").filter((l) => /^\s*\.(btn|fld|gfx|part|handle|layer-marker|card-frame canvas|card-content|show-scripts|author \.part)\b/.test(l));
}

describe("the look", () => {
  it("the app frame uses only palette colors", () => {
    for (const f of styleFiles) expect(offPalette(read(f)), f).toEqual([]);
  });

  it("the palette in styles.css matches src/app/palette.ts", () => {
    const vars: Record<string, string> = { "--chrome-ink": PALETTE.ink, "--chrome-paper": PALETTE.paper, "--paper-deep": PALETTE.paperDeep, "--desk": PALETTE.desk, "--desk-dot": PALETTE.deskDot, "--pumpkin": PALETTE.pumpkin, "--lantern": PALETTE.lantern, "--moss": PALETTE.moss, "--rose": PALETTE.rose };
    for (const [v, hex] of Object.entries(vars)) expect(css, v).toContain(`${v}: ${hex};`);
  });

  it("every card resets its ink and paper to pure black and white (28.1)", () => {
    const rule = css.slice(css.indexOf("\n.card-frame {\n"), css.indexOf("}", css.indexOf("\n.card-frame {\n")));
    expect(rule).toContain("--ink: #000;");
    expect(rule).toContain("--paper: #fff;");
    expect(rule).toContain("--checker: var(--checker-card);");
    expect(rule).toContain("color: var(--ink);");
  });

  it("what a card draws uses only its own black and white, never a palette color", () => {
    const rules = cardRules();
    expect(rules.length).toBeGreaterThan(20);
    for (const r of rules) {
      expect(r.match(/var\(--(chrome|pumpkin|lantern|moss|rose|desk|well|paper-deep)[a-z-]*\)/g) ?? [], r).toEqual([]);
      expect((r.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).filter((h) => !["#000", "#fff"].includes(h.toLowerCase())), r).toEqual([]);
    }
  });

  it("names colors in TypeScript only in palette.ts", () => {
    for (const f of appFiles.filter((x) => /\.tsx?$/.test(x) && !x.endsWith("palette.ts"))) {
      const quoted = [...read(f).matchAll(/["'`](#[0-9a-fA-F]{3,8}|rgba?\([^"'`]*|hsla?\([^"'`]*)["'`]/g)].map((m) => m[1]!);
      // a card's own black and white may appear anywhere (the picture importer starts from a white canvas)
      expect(quoted.filter((c) => !["#000", "#fff", "#000000", "#ffffff"].includes(c.toLowerCase())), f).toEqual([]);
    }
  });

  it("never blends a card to gray with opacity or filters", () => {
    for (const f of ["src/app/PartView.tsx", "src/app/CardView.tsx", "src/app/PictureCanvas.tsx"]) {
      const text = read(f);
      expect(text.match(/\bopacity\s*[:=]\s*\{?\s*0?\.\d+/g) ?? [], f).toEqual([]);
      expect(text.match(/\bfilter\s*:\s*(?!none)/g) ?? [], f).toEqual([]);
    }
    expect(cardRules().filter((r) => /opacity\s*:\s*0?\.\d|filter\s*:/.test(r))).toEqual([]);
  });

  it("keeps letters apart: the pixel font's fi and fl ligatures look like an 'A' (Aelds, Aickers)", () => {
    expect(css).toMatch(/body\s*\{[^}]*font-variant-ligatures:\s*none/);
    expect(css).toMatch(/button, input, textarea, select \{[^}]*font-variant-ligatures:\s*none/);
  });

  it("restyles what the browser would draw in gray or blue: selection, scroll bars, hints, check boxes, sliders", () => {
    expect(css).toMatch(/::selection\s*\{[^}]*background:\s*var\(--ink\)/);
    expect(css).toMatch(/scrollbar-color:\s*var\(--ink\) var\(--paper\)/);
    expect(css).toMatch(/::placeholder\s*\{[^}]*color:\s*var\(--ink\)[^}]*opacity:\s*1/);
    expect(css).toMatch(/input\[type="checkbox"\][^{]*\{[^}]*appearance:\s*none/);
    expect(css).toMatch(/input\[type="range"\]\s*\{[^}]*appearance:\s*none/);
  });

  it("loads nothing from another origin", () => {
    for (const f of [...styleFiles, "src/app/App.tsx", "src/app/Hero.tsx", "src/app/Sprite.tsx"]) {
      const urls = [...read(f).matchAll(/https?:\/\/[^\s"')]+/g)].map((m) => m[0]).filter((u) => !u.startsWith("http://www.w3.org/2000/svg"));
      expect(urls, f).toEqual([]);
    }
  });

  it("draws a disabled button as dithered words, not as words on a gray block", () => {
    for (const sel of [".push:disabled", ".btn:disabled"]) {
      const rule = css.split("\n").find((l) => l.startsWith(sel));
      expect(rule, sel).toBeDefined();
      expect(rule).toContain("background-clip: text");
      expect(rule).toContain("color: transparent");
    }
  });
});
