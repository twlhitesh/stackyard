// All AI settings come from environment variables, so moving from the free tier to a paid
// project, or changing models, never needs a code change (Requirement 21.5).

export interface AiConfig {
  apiKey: string;
  enabled: boolean;
  tier: "free" | "paid";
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
}

type Env = Record<string, string | undefined>;

const int = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Math.floor(Number(v)) : d);

export function readConfig(env: Env): AiConfig {
  const apiKey = env.GEMINI_API_KEY ?? "";
  const tier = env.GEMINI_TIER === "paid" ? "paid" : "free";
  return {
    apiKey,
    enabled: apiKey !== "" && env.AI_ENABLED !== "false",
    tier,
    primaryModel: env.AI_PRIMARY_MODEL || "gemini-3.8-flash",
    fallbackModel: env.AI_FALLBACK_MODEL || "gemini-3.5-flash-lite",
    visitorDailyLimit: int(env.AI_VISITOR_DAILY_LIMIT, 10),
    dailyBudget: int(env.AI_DAILY_BUDGET, tier === "paid" ? 5000 : 400),
    judgeReservePct: Math.min(90, Math.max(0, int(env.AI_JUDGE_RESERVE_PCT, 30))),
    judgeCodeHashes: (env.JUDGE_CODE_HASHES ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
    salt: env.AI_SALT || "stackyard-dev-salt",
    tokenSecret: env.AI_TOKEN_SECRET || env.AI_SALT || "stackyard-dev-secret",
    allowedOrigins: (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    providerTimeoutMs: int(env.AI_PROVIDER_TIMEOUT_MS, 50000),
  };
}

/** Countries where only paid Gemini services may be used (EEA, Switzerland, United Kingdom). */
export const PAID_ONLY_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IS", "IE", "IT", "LV", "LI", "LT", "LU", "MT", "NL", "NO", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "CH", "GB",
]);
