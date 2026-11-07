// Shared setup for the AI function tests: a fake model, fake settings, and a way to call the function.
import { createHash } from "node:crypto";
import { readConfig } from "../api/_lib/config";
import type { Deps } from "../api/_lib/handler";
import type { AIProvider, ChatMessage, ProviderResult } from "../api/_lib/provider";
import { MemoryStore } from "../api/_lib/store";
import type { GenerateResponse } from "../src/ai/protocol";

export class FakeModel implements AIProvider {
  calls: { model: string; system: string; messages: ChatMessage[] }[] = [];
  constructor(private script: (n: number, model: string) => ProviderResult) {}
  async generate(r: { model: string; system: string; messages: ChatMessage[] }): Promise<ProviderResult> {
    this.calls.push({ model: r.model, system: r.system, messages: r.messages });
    return this.script(this.calls.length, r.model);
  }
}

export const answer = (o: unknown): ProviderResult => ({ kind: "text", text: JSON.stringify(o) });

// made up at run time, only for these tests
export const TEST_ACCESS = ["test", "access", "word"].join("-");
const SALT = "test-salt";

export function makeDeps(provider: AIProvider, env: Record<string, string> = {}): Deps {
  const hash = createHash("sha256").update(SALT + TEST_ACCESS).digest("hex");
  const config = readConfig({ GEMINI_API_KEY: "k", AI_SALT: SALT, AI_TOKEN_SECRET: "s", "JUDGE_CODE_HASHES": hash, ...env });
  return { config, store: new MemoryStore(), provider, now: () => new Date("2026-12-20T12:00:00Z") };
}

export function postJson(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://stackyard.test/api/generate", { method: "POST", headers: { origin: "https://stackyard.test", host: "stackyard.test", "x-forwarded-for": "1.2.3.4", ...headers }, body: JSON.stringify(body) });
}

export const readJson = async (r: Response) => (await r.json()) as GenerateResponse & { code?: string };
