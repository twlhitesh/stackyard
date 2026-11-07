import { readConfig } from "./config";
import type { Deps } from "./handler";
import { GeminiProvider } from "./provider";
import { storeFromEnv } from "./store";

let cached: Deps | null = null;

/** Builds the real dependencies from environment variables (once per server instance). */
export function realDeps(env: Record<string, string | undefined> = process.env): Deps {
  cached ??= { config: readConfig(env), store: storeFromEnv(env), provider: new GeminiProvider(env.GEMINI_API_KEY ?? "") };
  return cached;
}