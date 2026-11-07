import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const SKIP = new Set(["node_modules", ".git", "dist", "dist-player", "shots", "test-results", "playwright-report"]);
const PATTERNS: [RegExp, string][] = [
  [/AIza[0-9A-Za-z_-]{30,}/, "a Google API key"],
  [/GEMINI_API_KEY\s*[=:]\s*["']?(?!\s|["']|$)[A-Za-z0-9_-]{12,}/, "a GEMINI_API_KEY value"],
  [/UPSTASH_REDIS_REST_TOKEN\s*[=:]\s*["']?[A-Za-z0-9_=-]{16,}/, "an Upstash token"],
];

function* files(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith(".env")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (fs.statSync(p).size < 2_000_000) yield p;
  }
}

describe("no secrets in the repository or the built client (31.5)", () => {
  it("finds no API keys in committed files", () => {
    const hits: string[] = [];
    for (const f of files(root)) {
      if (!/\.(ts|tsx|js|mjs|json|md|html|css|yml|yaml|txt|kiro)$/.test(f)) continue;
      const text = fs.readFileSync(f, "utf8");
      for (const [re, what] of PATTERNS) if (re.test(text)) hits.push(`${path.relative(root, f)}: ${what}`);
    }
    expect(hits).toEqual([]);
  });

  it("keeps .env files out of git and the judge code out of source", () => {
    expect(fs.readFileSync(path.join(root, ".gitignore"), "utf8")).toMatch(/^\.env$/m);
    expect(fs.readFileSync(path.join(root, ".gitignore"), "utf8")).not.toMatch(/\.kiro/);
  });

  it("does not put any API secret into the client bundle", () => {
    const dist = path.join(root, "dist");
    if (!fs.existsSync(dist)) return; // only checked after a build
    const hits: string[] = [];
    for (const f of files(dist)) {
      const text = fs.readFileSync(f, "utf8");
      for (const [re, what] of PATTERNS) if (re.test(text)) hits.push(`${path.relative(root, f)}: ${what}`);
      if (/generativelanguage\.googleapis\.com/.test(text)) hits.push(`${path.relative(root, f)}: provider address in client code`);
    }
    expect(hits).toEqual([]);
  });
});
