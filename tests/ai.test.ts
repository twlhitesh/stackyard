import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyChanges } from "../src/ai/changes";
import { stackFromAi, stackToAi } from "../src/ai/format";
import { systemPrompt } from "../src/ai/prompts";
import { handleGenerate, handleStatus, type Deps } from "../api/_lib/handler";
import { readConfig } from "../api/_lib/config";
import { MemoryStore } from "../api/_lib/store";
import type { AIProvider, ProviderResult } from "../api/_lib/provider";
import { validateStack } from "../src/validator/validate";
import type { GenerateResponse } from "../src/ai/protocol";

const GOOD = {
  name: "Quiz",
  cards: [
    {
      name: "Start",
      parts: [
        { type: "field", name: "Title", x: 20, y: 20, w: 300, h: 40, text: "Quiz", style: "transparent", size: 28 },
        { type: "button", name: "Go", x: 20, y: 100, w: 100, h: 30, script: 'on mouseUp\n  -- go to the second card\n  go to card "End"\nend mouseUp' },
      ],
    },
    { name: "End", parts: [{ type: "field", name: "Msg", x: 20, y: 20, w: 300, h: 40, text: "Done" }] },
  ],
};
const BAD = { name: "Quiz", cards: [{ name: "Start", parts: [{ type: "button", name: "Go", x: 1, y: 1, w: 90, h: 30, script: "on mouseUp\n  -- try\n  teleport home\nend mouseUp" }] }] };

class Fake implements AIProvider {
  calls: { model: string; messages: number }[] = [];
  constructor(private script: (n: number, model: string) => ProviderResult) {}
  async generate(r: { model: string; messages: unknown[] }): Promise<ProviderResult> {
    this.calls.push({ model: r.model, messages: r.messages.length });
    return this.script(this.calls.length, r.model);
  }
}
const text = (o: unknown): ProviderResult => ({ kind: "text", text: JSON.stringify(o) });

const JUDGE = "ghost-1234";
const salt = "test-salt";
function deps(provider: AIProvider, env: Record<string, string> = {}): Deps {
  const config = readConfig({ GEMINI_API_KEY: "k", AI_SALT: salt, AI_TOKEN_SECRET: "s", JUDGE_CODE_HASHES: createHash("sha256").update(salt + JUDGE).digest("hex"), ...env });
  return { config, store: new MemoryStore(), provider, now: () => new Date("2026-12-20T12:00:00Z") };
}
function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://stackyard.test/api/generate", { method: "POST", headers: { origin: "https://stackyard.test", host: "stackyard.test", "x-forwarded-for": "1.2.3.4", ...headers }, body: JSON.stringify(body) });
}
const create = (extra: Record<string, unknown> = {}) => ({ mode: "create", text: "a short quiz about planets", adult: true, attempt: 1, ...extra });
const read = async (r: Response) => (await r.json()) as GenerateResponse & { code?: string };

describe("AI function", () => {
  it("returns a checked stack on the first try", async () => {
    const d = deps(new Fake(() => text(GOOD)));
    const r = await read(await handleGenerate(post(create()), d));
    expect(r.ok && "kind" in r && r.kind).toBe("stack");
    const s = await read(await handleStatus(new Request("https://x/api/status"), d)) as unknown as { stats: Record<string, number> };
    expect(s.stats.started).toBe(1);
    expect(s.stats.firstTry).toBe(1);
  });

  it("sends problems back, accepts the signed retry, and rejects a forged one", async () => {
    const fake = new Fake((n) => (n === 1 ? text(BAD) : text(GOOD)));
    const d = deps(fake);
    const first = await read(await handleGenerate(post(create()), d));
    expect(first.ok).toBe(false);
    if (first.ok || !("retry" in first) || !first.retry) throw new Error("expected a retry");
    expect(first.issues[0]).toContain("teleport");
    const forged = await handleGenerate(post(create({ attempt: 2, genId: first.genId, token: "nope", feedback: { issues: first.issues, previous: first.previous } })), d);
    expect(forged.status).toBe(400);
    const second = await read(await handleGenerate(post(create({ attempt: 2, genId: first.genId, token: first.token, feedback: { issues: first.issues, previous: first.previous } })), d));
    expect(second.ok && "attempts" in second && second.attempts).toBe(2);
    expect(fake.calls[1]!.messages).toBe(3); // request, previous answer, problems
  });

  it("gives up with a plain message after 3 failed attempts", async () => {
    const d = deps(new Fake(() => ({ kind: "text", text: "not json at all" })));
    let r = await read(await handleGenerate(post(create()), d));
    for (let a = 2; a <= 3; a++) {
      if (r.ok || !("retry" in r) || !r.retry) throw new Error("expected retry");
      r = await read(await handleGenerate(post(create({ attempt: a, genId: r.genId, token: r.token, feedback: { issues: r.issues, previous: r.previous } })), d));
    }
    expect(r.ok).toBe(false);
    expect("code" in r && r.code).toBe("failed");
  });

  it("falls back to the second model on a quota error (21.4)", async () => {
    const fake = new Fake((_n, model) => (model === "gemini-3.8-flash" ? { kind: "quota" } : text(GOOD)));
    const r = await read(await handleGenerate(post(create()), deps(fake)));
    expect(r.ok).toBe(true);
    expect(fake.calls.map((c) => c.model)).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
  });

  it("explains blocked requests", async () => {
    const r = await read(await handleGenerate(post(create()), deps(new Fake(() => ({ kind: "blocked" })))));
    expect("code" in r && r.code).toBe("blocked");
    expect("message" in r && r.message).toBe("The AI helper can't help with that. Try describing your stack another way.");
  });

  it("limits visitors per day but not judges (22.5, 22.7)", async () => {
    const d = deps(new Fake(() => text(GOOD)), { AI_VISITOR_DAILY_LIMIT: "2" });
    expect((await read(await handleGenerate(post(create()), d))).ok).toBe(true);
    expect((await read(await handleGenerate(post(create()), d))).ok).toBe(true);
    const third = await read(await handleGenerate(post(create()), d));
    expect("code" in third && third.code).toBe("limit");
    const judge = await read(await handleGenerate(post(create({ judgeCode: JUDGE })), d));
    expect(judge.ok).toBe(true);
  });

  it("keeps a reserve of the daily budget for judges (22.6)", async () => {
    const d = deps(new Fake(() => text(GOOD)), { AI_DAILY_BUDGET: "10", AI_JUDGE_RESERVE_PCT: "30", AI_VISITOR_DAILY_LIMIT: "100" });
    let refused = 0;
    for (let i = 0; i < 10; i++) {
      const r = await read(await handleGenerate(post(create(), { "x-forwarded-for": `9.9.9.${i}` }), d));
      if (!r.ok) refused++;
    }
    expect(refused).toBe(3);
    expect((await read(await handleGenerate(post(create({ judgeCode: JUDGE })), d))).ok).toBe(true);
  });

  it("rejects wrong judge codes and limits guesses (22.9)", async () => {
    const d = deps(new Fake(() => text(GOOD)));
    for (let i = 0; i < 5; i++) expect(((await read(await handleGenerate(post(create({ judgeCode: "wrong" })), d))) as { code?: string }).code).toBe("badcode");
    expect(((await read(await handleGenerate(post(create({ judgeCode: JUDGE })), d))) as { code?: string }).code).toBe("limit");
  });

  it("applies the region rule only on the free tier (22.4)", async () => {
    const fake = new Fake(() => text(GOOD));
    const free = await read(await handleGenerate(post(create(), { "x-vercel-ip-country": "DE" }), deps(fake)));
    expect("code" in free && free.code).toBe("region");
    const paid = await read(await handleGenerate(post(create(), { "x-vercel-ip-country": "DE" }), deps(fake, { GEMINI_TIER: "paid" })));
    expect(paid.ok).toBe(true);
  });

  it("needs the adult confirmation, a key, and the app's own origin", async () => {
    const d = deps(new Fake(() => text(GOOD)));
    expect(((await read(await handleGenerate(post(create({ adult: false })), d))) as { code?: string }).code).toBe("age");
    expect(((await read(await handleGenerate(post(create()), deps(new Fake(() => text(GOOD)), { AI_ENABLED: "false" })))) as { code?: string }).code).toBe("off");
    const wrong = await handleGenerate(post(create(), { origin: "https://evil.example" }), d);
    expect(wrong.status).toBe(403);
  });

  it("never exposes the key or provider details, and stores only counters (21.9, 23.1)", async () => {
    const fakeKey = ["SECRET", "KEY", "123"].join("-"); // built at runtime so the repo scan stays clean
    const d = deps(new Fake(() => text(GOOD)), { GEMINI_API_KEY: fakeKey });
    const res = await handleGenerate(post(create({ text: "a quiz about my secret diary entries" })), d);
    expect(JSON.stringify(await res.json())).not.toContain(fakeKey);
    const store = d.store as unknown as { m: Map<string, unknown> };
    for (const k of store.m.keys()) expect(k).not.toMatch(/diary|quiz|1\.2\.3\.4/);
  });

  it("changes an open stack and leaves everything else alone (19.4)", async () => {
    const base = stackFromAi(GOOD);
    const ops = { summary: "Added a hint.", ops: [{ op: "addPart", card: "End", part: { type: "field", name: "Hint", x: 20, y: 100, w: 200, h: 30, text: "Well done" } }] };
    const d = deps(new Fake(() => text(ops)));
    const r = await read(await handleGenerate(post({ mode: "change", text: "add a hint to the last card", adult: true, attempt: 1, stack: base }), d));
    expect(r.ok && "kind" in r && r.kind).toBe("changes");
    const applied = applyChanges(base, ops);
    expect(applied.stack.cards[0]).toEqual(base.cards[0]);
    expect(applied.stack.cards[1]!.parts.length).toBe(2);
    expect(base.cards[1]!.parts.length).toBe(1);
    expect((await validateStack(applied.stack)).ok).toBe(true);
  });
});

describe("AI format and prompt", () => {
  it("round-trips a stack through the AI format", () => {
    const s = stackFromAi(GOOD);
    const again = stackFromAi(stackToAi(s));
    expect(stackToAi(again)).toEqual(stackToAi(s));
  });

  it("explains format problems in plain English", () => {
    expect(() => stackFromAi({ name: "x", cards: [{ name: "a", parts: [{ type: "wheel" }] }] })).toThrow(/type/);
    expect(() => stackFromAi({ name: "x" })).toThrow(/cards/);
  });

  it("puts the whole Language_Reference into the prompt (9.5)", () => {
    const p = systemPrompt();
    expect(p).toContain("COMMAND put:");
    expect(p).toContain("MESSAGE mouseUp:");
    expect(p.length).toBeLessThan(50000);
  });
});
