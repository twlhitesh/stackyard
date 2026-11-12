// All AI settings come from environment variables, so changing vendors, models or budgets never needs a code change.

import { readTraceConfig, type TraceConfig } from "./trace.js";

export interface ProviderConfig {
  url: string;
  key: string;
  auth: "api-key" | "bearer";
  extra?: Record<string, unknown>;
}

export interface ArtConfig {
  enabled: boolean;
  /** Foundry resource, for example https://name.services.ai.azure.com */
  endpoint: string;
  key: string;
  /** FLUX.2 deployment that draws, and the vision deployment that finds objects in a picture */
  artDeployment: string;
  eyeDeployment: string;
  eyeUrl: string;
  /** Prices in US dollars, used to keep the daily budget */
  pictureUsd: number;
  lookUsd: number;
  /** Dollars per day for all pictures, everyone together (Pacific day) */
  dailyUsd: number;
  /** Dollars for pictures in total, ever: the hard stop that keeps the Azure credit from running out */
  totalUsd: number;
  /** Share of the daily dollars public visitors may use; judges and the builder can use all of it */
  publicPct: number;
  visitorDailyPictures: number;
  judgeDailyPictures: number;
  maxPicturesPerStack: number;
}

export interface AiConfig {
  enabled: boolean;
  /** "paid" when every vendor is a paid service. Shown in the status, never used to refuse people. */
  tier: "free" | "paid";
  providers: Record<string, ProviderConfig>;
  /** "<provider>:<model>", for example "azure:text" */
  primaryModel: string;
  fallbackModel: string;
  visitorDailyLimit: number;
  dailyBudget: number; // provider requests per day, all users
  judgeReservePct: number; // share of the budget kept for judges
  judgeCodeHashes: string[]; // sha256(salt + code), hex
  salt: string;
  tokenSecret: string;
  allowedOrigins: string[];
  providerTimeoutMs: number;
  /** how long the primary may take when a fallback exists; the fallback gets what is left of the minute */
  primaryTimeoutMs: number;
  art: ArtConfig;
  /** Langfuse observability; off without keys */
  trace: TraceConfig;
}

type Env = Record<string, string | undefined>;

const int = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Math.floor(Number(v)) : d);
const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const trimSlash = (s: string) => s.replace(/\/+$/, "");

export function readConfig(env: Env): AiConfig {
  const providers: Record<string, ProviderConfig> = {};
  const azureEndpoint = trimSlash(env.AZURE_AI_ENDPOINT ?? "");
  const azureKey = env.AZURE_AI_KEY ?? "";
  if (azureEndpoint && azureKey) {
    // the OpenAI-compatible route lives on the resource's openai.azure.com host
    const openaiHost = azureEndpoint.replace(".services.ai.azure.com", ".openai.azure.com").replace(".cognitiveservices.azure.com", ".openai.azure.com");
    providers.azure = { url: `${openaiHost}/openai/v1/chat/completions`, key: azureKey, auth: "api-key", extra: { reasoning_effort: env.AZURE_REASONING_EFFORT || "low" } };
  }
  if (env.GROQ_API_KEY) providers.groq = { url: "https://api.groq.com/openai/v1/chat/completions", key: env.GROQ_API_KEY, auth: "bearer", extra: { include_reasoning: false } };

  const primaryModel = env.AI_PRIMARY_MODEL || (providers.azure ? `azure:${env.AZURE_TEXT_DEPLOYMENT || "writer"}` : "groq:openai/gpt-oss-120b");
  const fallbackModel = env.AI_FALLBACK_MODEL ?? (providers.azure && providers.groq ? "groq:openai/gpt-oss-120b" : "");
  const route = (m: string) => m.slice(0, Math.max(0, m.indexOf(":")));
  const tier = env.AI_TIER === "free" ? "free" : "paid";

  const artReady = !!(azureEndpoint && azureKey);
  const eyeHost = azureEndpoint.replace(".services.ai.azure.com", ".openai.azure.com");
  return {
    enabled: !!providers[route(primaryModel)] && env.AI_ENABLED !== "false",
    tier,
    providers,
    primaryModel,
    fallbackModel,
    visitorDailyLimit: int(env.AI_VISITOR_DAILY_LIMIT, 500),
    dailyBudget: int(env.AI_DAILY_BUDGET, 3000),
    judgeReservePct: Math.min(90, Math.max(0, int(env.AI_JUDGE_RESERVE_PCT, 0))),
    judgeCodeHashes: (env.JUDGE_CODE_HASHES ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
    salt: env.AI_SALT || "stackyard-dev-salt",
    tokenSecret: env.AI_TOKEN_SECRET || env.AI_SALT || "stackyard-dev-secret",
    allowedOrigins: (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    providerTimeoutMs: int(env.AI_PROVIDER_TIMEOUT_MS, 100000),
    primaryTimeoutMs: int(env.AI_PRIMARY_TIMEOUT_MS, 90000),
    art: {
      enabled: artReady && env.AI_ART_ENABLED !== "false",
      endpoint: azureEndpoint,
      key: azureKey,
      artDeployment: env.AZURE_ART_DEPLOYMENT || "art",
      eyeDeployment: env.AZURE_EYE_DEPLOYMENT || "eye",
      eyeUrl: `${eyeHost}/openai/v1/chat/completions`,
      pictureUsd: num(env.AI_PICTURE_USD, 0.03),
      lookUsd: num(env.AI_LOOK_USD, 0.001),
      dailyUsd: num(env.AI_ART_DAILY_USD, 6),
      totalUsd: num(env.AI_ART_TOTAL_USD, 80),
      publicPct: Math.min(100, Math.max(0, int(env.AI_ART_PUBLIC_PCT, 100))),
      visitorDailyPictures: int(env.AI_VISITOR_DAILY_PICTURES, 200),
      judgeDailyPictures: int(env.AI_JUDGE_DAILY_PICTURES, 200),
      maxPicturesPerStack: Math.min(20, Math.max(0, int(env.AI_MAX_PICTURES_PER_STACK, 12))),
    },
    trace: readTraceConfig(env),
  };
}
