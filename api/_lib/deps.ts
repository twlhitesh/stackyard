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
    return { config: { ...config, enabled: true, primaryModel: "fake:fake", fallbackModel: "", art: { ...config.art, enabled: true } }, store: new MemoryStore(), provider: new RouterProvider({ fake: new FakeProvider() }), draw: fakeDraw };
  }
  warnAboutWeakSetup(env);
  const routes: Record<string, AIProvider> = {};
  for (const [name, p] of Object.entries(config.providers)) routes[name] = new OpenAiCompatProvider(p);
  return {
    config,
    store: storeFromEnv(env),
    provider: new RouterProvider(routes),
    draw: config.art.enabled ? (prompt, spots, signal) => drawCard(config.art, prompt, spots, signal) : undefined,
  };
}

/** In production, say so in the logs when the signing secrets or the shared counters are missing. The function still runs. */
function warnAboutWeakSetup(env: Record<string, string | undefined>): void {
  if (env.VERCEL_ENV !== "production") return;
  if (!env.AI_SALT || !env.AI_TOKEN_SECRET) console.warn("AI_SALT and AI_TOKEN_SECRET are not set: picture tickets and retry tokens use public default secrets.");
  if (!(env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL)) console.warn("No Upstash Redis is configured: the daily limits are counted per server instance, not across all of them.");
}

/** The dependencies for this server instance (built once). */
export function realDeps(env: Record<string, string | undefined> = process.env): Deps {
  cached ??= buildDeps(env);
  return cached;
}
