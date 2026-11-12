import { drawCard } from "./art.js";
import { readConfig } from "./config.js";
import { fakeAiAllowed, FakeProvider, fakeDraw } from "./fake.js";
import type { Deps } from "./handler.js";
import { OpenAiCompatProvider, RouterProvider, type AIProvider } from "./provider.js";
import { MemoryStore, storeFromEnv } from "./store.js";

let cached: Deps | null = null;

/**
 * Builds dependencies from environment variables. Azure AI Foundry is the primary (AZURE_AI_ENDPOINT and
 * AZURE_AI_KEY) and Groq the backup (GROQ_API_KEY). The fake provider is chosen only when fakeAiAllowed()
 * says so (never in production or on Vercel).
 */
export function buildDeps(env: Record<string, string | undefined>): Deps {
  const config = readConfig(env);
  if (fakeAiAllowed(env)) {
    return { config: { ...config, enabled: true, visitorDailyLimit: 1000, primaryModel: "fake:fake", fallbackModel: "", art: { ...config.art, enabled: true } }, store: new MemoryStore(), provider: new RouterProvider({ fake: new FakeProvider() }), draw: fakeDraw };
  }
  const routes: Record<string, AIProvider> = {};
  for (const [name, p] of Object.entries(config.providers)) routes[name] = new OpenAiCompatProvider(p);
  return {
    config,
    store: storeFromEnv(env),
    provider: new RouterProvider(routes),
    draw: config.art.enabled ? (prompt, spots, signal) => drawCard(config.art, prompt, spots, signal) : undefined,
  };
}

/** The dependencies for this server instance (built once). */
export function realDeps(env: Record<string, string | undefined> = process.env): Deps {
  cached ??= buildDeps(env);
  return cached;
}
