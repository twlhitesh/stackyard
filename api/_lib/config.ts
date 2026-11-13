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
  dailyBudget: number; // provider requests per day, all users
  /** new builds one visitor may start per hour; a loose guard against scripts, far above what a person does */
  hourlyBuildsPerVisitor: number;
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
    dailyBudget: int(env.AI_DAILY_BUDGET, 3000),
    hourlyBuildsPerVisitor: int(env.AI_BUILDS_PER_VISITOR_HOUR, 40),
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
      maxPicturesPerStack: Math.min(20, Math.max(0, int(env.AI_MAX_PICTURES_PER_STACK, 12))),
    },
    trace: readTraceConfig(env),
  };
}
