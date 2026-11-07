// The fake AI provider is for browser tests only. These tests prove it cannot be switched on in production,
// that the real provider still needs its key from the environment, and that the browser files never contain it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { build } from "vite";
import { buildDeps } from "../api/_lib/deps";
import { FAKE_AI_VARIABLE, FAKE_PROVIDER_MARKER, FakeProvider, fakeAiAllowed } from "../api/_lib/fake";
import { handleGenerate } from "../api/_lib/handler";
import { GeminiProvider } from "../api/_lib/provider";
import { applyChanges } from "../src/ai/changes";
import { validateStack } from "../src/validator/validate";
import { makeDeps, postJson, readJson } from "./aiHarness";

const root = path.resolve(__dirname, "..");
const ON = { [FAKE_AI_VARIABLE]: "1" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the fake AI switch", () => {
  it("is on only with an explicit 1 outside production and outside Vercel", () => {
    expect(fakeAiAllowed(ON)).toBe(true);
    expect(fakeAiAllowed({ ...ON, NODE_ENV: "development" })).toBe(true);
    expect(fakeAiAllowed({ ...ON, NODE_ENV: "test" })).toBe(true);
    for (const v of [undefined, "", "0", "true", "yes", "2", " 1"]) expect(fakeAiAllowed({ [FAKE_AI_VARIABLE]: v }), `value ${JSON.stringify(v)}`).toBe(false);
    expect(fakeAiAllowed({})).toBe(false);
  });

  it("refuses to turn on in production or on Vercel", () => {
    expect(fakeAiAllowed({ ...ON, NODE_ENV: "production" })).toBe(false);
    expect(fakeAiAllowed({ ...ON, NODE_ENV: "PRODUCTION" })).toBe(false);
    expect(fakeAiAllowed({ ...ON, VERCEL: "1" })).toBe(false);
    expect(fakeAiAllowed({ ...ON, VERCEL: "" })).toBe(false);
    for (const env of ["production", "preview", "development"]) expect(fakeAiAllowed({ ...ON, VERCEL_ENV: env })).toBe(false);
  });
});

describe("which provider the function builds", () => {
  const realKey = ["not", "a", "real", "key"].join("-"); // made up at run time

  it("builds the real provider, with the key from the environment, when the fake is not asked for", () => {
    const d = buildDeps({ GEMINI_API_KEY: realKey });
    expect(d.provider).toBeInstanceOf(GeminiProvider);
    expect(d.config.apiKey).toBe(realKey);
    expect(d.config.enabled).toBe(true);
  });

  it("keeps the real provider when the variable is set in production or on Vercel", () => {
    for (const extra of [{ NODE_ENV: "production" }, { VERCEL: "1" }, { VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }]) {
      const d = buildDeps({ GEMINI_API_KEY: realKey, ...ON, ...extra });
      expect(d.provider, JSON.stringify(extra)).toBeInstanceOf(GeminiProvider);
      expect(d.provider).not.toBeInstanceOf(FakeProvider);
      expect(d.config.apiKey).toBe(realKey);
    }
  });

  it("still switches the AI off without a key, even with the variable set in production", () => {
    for (const env of [{}, { ...ON, NODE_ENV: "production" }, { ...ON, VERCEL: "1" }]) {
      const d = buildDeps(env);
      expect(d.provider).toBeInstanceOf(GeminiProvider);
      expect(d.config.enabled).toBe(false);
      expect(d.config.apiKey).toBe("");
    }
  });

  it("builds the fake only when allowed, and then never carries a key", () => {
    const d = buildDeps({ ...ON, GEMINI_API_KEY: realKey });
    expect(d.provider).toBeInstanceOf(FakeProvider);
    expect(d.config.enabled).toBe(true);
    expect(d.config.apiKey).toBe("");
    expect(JSON.stringify(d.config)).not.toContain(realKey);
  });

  it("the deployed entry points ignore the variable in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv(FAKE_AI_VARIABLE, "1");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.resetModules();
    const generate = await import("../api/generate");
    const status = await import("../api/status");
    const st = (await (await status.GET(new Request("https://stackyard.test/api/status"))).json()) as { state: string };
    expect(st.state).toBe("off"); // the real function, with no key, is off; the fake would say "available"
    const res = await generate.POST(postJson({ mode: "create", text: "A flashcard quiz about the planets", adult: true, attempt: 1 }));
    expect((await readJson(res)).code).toBe("off");
  });

  it("the entry points use the fake only outside production when asked", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv(FAKE_AI_VARIABLE, "1");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.resetModules();
    const generate = await import("../api/generate");
    const res = await generate.POST(postJson({ mode: "create", text: "A flashcard quiz about the planets", adult: true, attempt: 1 }));
    expect(await readJson(res)).toMatchObject({ ok: true, kind: "stack" });
  });
});

describe("the fake answers", () => {
  const ask = async (provider: FakeProvider, body: Record<string, unknown>) => readJson(await handleGenerate(postJson({ adult: true, attempt: 1, ...body }), makeDeps(provider)));

  it("makes a stack that passes the checks, the same way every time", async () => {
    const a = await ask(new FakeProvider(), { mode: "create", text: "A flashcard quiz about the planets" });
    const b = await ask(new FakeProvider(), { mode: "create", text: "A flashcard quiz about the planets" });
    expect(a).toMatchObject({ ok: true, kind: "stack", attempts: 1 });
    if (!a.ok || a.kind !== "stack") throw new Error("expected a stack");
    expect((await validateStack(a.stack, { aiLimits: true })).issues).toEqual([]);
    expect(a).toEqual(b);
  });

  it("changes a stack with a change set that passes the checks, and differs from the first answer", async () => {
    const made = await ask(new FakeProvider(), { mode: "create", text: "A flashcard quiz about the planets" });
    if (!made.ok || made.kind !== "stack") throw new Error("expected a stack");
    const first = await ask(new FakeProvider(), { mode: "change", text: "Add a thank you card", stack: made.stack });
    const second = await ask(new FakeProvider(), { mode: "change", text: "Add a thank you card", stack: made.stack });
    expect(first).toMatchObject({ ok: true, kind: "changes" });
    expect(first).toEqual(second);
    expect(first).not.toEqual(made);
    if (!first.ok || first.kind !== "changes") throw new Error("expected changes");
    const result = applyChanges(made.stack, first.ops);
    expect((await validateStack(result.stack)).issues).toEqual([]);
    expect(result.stack.cards.length).toBe(made.stack.cards.length + 1);
    expect(result.entries.some((e) => e.kind === "changed" && e.oldScript !== e.newScript)).toBe(true);
  });

  it("picks a free card name when Thank you is already taken", async () => {
    const made = await ask(new FakeProvider(), { mode: "create", text: "A flashcard quiz about the planets" });
    if (!made.ok || made.kind !== "stack") throw new Error("expected a stack");
    const once = await ask(new FakeProvider(), { mode: "change", text: "Add a thank you card", stack: made.stack });
    if (!once.ok || once.kind !== "changes") throw new Error("expected changes");
    const next = applyChanges(made.stack, once.ops).stack;
    const twice = await ask(new FakeProvider(), { mode: "change", text: "Add another thank you card", stack: next });
    expect(twice).toMatchObject({ ok: true, kind: "changes" });
    if (!twice.ok || twice.kind !== "changes") throw new Error("expected changes");
    expect(applyChanges(next, twice.ops).stack.cards.map((c) => c.name)).toContain("Thank you 2");
  });
});

// ---------- the browser files ----------

const MARKERS = [FAKE_PROVIDER_MARKER, FAKE_AI_VARIABLE, "FakeProvider"];
const KEY_WORDS = ["GEMINI_API_KEY", "x-goog-api-key", "generativelanguage.googleapis.com"];

function* filesIn(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* filesIn(p);
    else yield p;
  }
}

function findings(dir: string, words: string[]): string[] {
  const hits: string[] = [];
  for (const f of filesIn(dir)) {
    const text = fs.readFileSync(f, "utf8");
    for (const w of words) if (text.includes(w)) hits.push(`${path.relative(root, f)} contains ${w}`);
  }
  return hits;
}

describe("the fake and the key stay out of the browser", () => {
  it("nothing the browser entry points import comes from api/ or mentions the fake", () => {
    const seen = new Set<string>();
    const queue = [path.join(root, "src/main.tsx"), path.join(root, "src/player/main.tsx")];
    const bad: string[] = [];
    while (queue.length) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const text = fs.readFileSync(file, "utf8");
      for (const w of [...MARKERS, ...KEY_WORDS]) if (text.includes(w)) bad.push(`${path.relative(root, file)} contains ${w}`);
      if (!/\.(ts|tsx)$/.test(file)) continue;
      for (const m of text.matchAll(/(?:from\s+|import\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
        const base = path.resolve(path.dirname(file), m[1]!);
        const next = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
        if (!next) continue;
        if (path.relative(root, next).startsWith("api" + path.sep)) bad.push(`${path.relative(root, file)} imports ${path.relative(root, next)}`);
        queue.push(next);
      }
    }
    expect(seen.size).toBeGreaterThan(20); // the walk really followed the imports
    expect(bad).toEqual([]);
  });

  it("an existing build in dist does not contain the fake or any key words", () => {
    const dist = path.join(root, "dist");
    if (!fs.existsSync(dist)) return; // only checked when a build exists
    expect(findings(dist, [...MARKERS, ...KEY_WORDS])).toEqual([]);
  });

  it("a fresh production build does not contain the fake or any key words", async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "stackyard-build-"));
    try {
      vi.stubEnv("NODE_ENV", "production");
      await build({ root, logLevel: "silent", build: { outDir: out, emptyOutDir: true } });
      expect([...filesIn(out)].length).toBeGreaterThan(1);
      expect(findings(out, [...MARKERS, ...KEY_WORDS])).toEqual([]);
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  }, 180_000);
});
