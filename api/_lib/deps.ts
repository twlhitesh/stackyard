import { readConfig } from "./config";
import { fakeAiAllowed, FakeProvider } from "./fake";
import type { Deps } from "./handler";
import { GeminiProvider } from "./provider";
import { MemoryStore, storeFromEnv } from "./store";

let cached: Deps | null = null;

/**
 * Builds dependencies from environment variables. The real Gemini provider is the default and always
 * needs GEMINI_API_KEY. The fake provider is chosen only when fakeAiAllowed() says so (never in production or on Vercel).
 */
export function buildDeps(env: Record<string, string | undefined>): Deps {
  const config = readConfig(env);
  if (fakeAiAllowed(env)) return { config: { ...config, apiKey: "", enabled: true, visitorDailyLimit: 1000 }, store: new MemoryStore(), provider: new FakeProvider() };
  return { config, store: storeFromEnv(env), provider: new GeminiProvider(env.GEMINI_API_KEY ?? "") };
}

/** The dependencies for this server instance (built once). */
export function realDeps(env: Record<string, string | undefined> = process.env): Deps {
  cached ??= buildDeps(env);
  return cached;
}
