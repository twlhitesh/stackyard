// The AI function. One call = one attempt; the app repeats up to 3 times, passing the problems back.
// Nothing about prompts, stacks or people is stored or logged: only daily counters.

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { MAX_ATTEMPTS, validateRequest, type ErrorCode, type GenerateRequest, type GenerateResponse, type StatusResponse } from "../../src/ai/protocol";
import { feedbackMessage, systemFor } from "../../src/ai/prompts";
import { PAID_ONLY_COUNTRIES, type AiConfig } from "./config";
import { checkAnswer, prepare } from "./modes";
import type { AIProvider, ChatMessage, ProviderResult } from "./provider";
import type { CounterStore } from "./store";

export interface Deps {
  config: AiConfig;
  store: CounterStore;
  provider: AIProvider;
  now?: () => Date;
}

const DAY = 48 * 3600;
const STAT_NAMES = ["started", "completed", "failed", "firstTry", "attemptsTotal", "fallback", "blocks", "refusals", "vf_syntax", "vf_unknown", "vf_reference", "vf_runtime", "vf_limit", "vf_style", "vf_format"];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const fail = (code: ErrorCode, message: string, status = 200) => json({ ok: false, code, message } satisfies GenerateResponse, status);

export function pacificDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const hmac = (secret: string, s: string) => createHmac("sha256", secret).update(s).digest("hex");
function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function originOk(req: Request, c: AiConfig): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  if (c.allowedOrigins.length) return c.allowedOrigins.includes(origin);
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function handleGenerate(req: Request, d: Deps): Promise<Response> {
  const c = d.config;
  const now = d.now?.() ?? new Date();
  const today = pacificDay(now);
  const stat = (name: string, by = 1) => (async () => { for (let i = 0; i < by; i++) await d.store.incr(`stat:${today}:${name}`, 8 * DAY).catch(() => 0); })();
  try {
    if (req.method !== "POST") return fail("bad_request", "That request was not understood.", 405);
    if (!originOk(req, c)) return fail("origin", "This request did not come from the Stackyard page.", 403);
    const raw = await req.text();
    if (raw.length > 450_000) return fail("bad_request", "That request is too big.", 413);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return fail("bad_request", "That request was not understood.", 400);
    }
    const v = validateRequest(body);
    if (!v.ok) return fail("bad_request", v.message, 400);
    const r: GenerateRequest = v.req;

    if (!c.enabled) return fail("off", "The AI helper is turned off right now. Everything else in Stackyard still works.");
    if (!r.adult) return fail("age", "The AI helper is for adults (18 or older). Everything else in Stackyard still works.");
    const country = (req.headers.get("x-vercel-ip-country") ?? "").toUpperCase();
    if (c.tier === "free" && PAID_ONLY_COUNTRIES.has(country)) {
      await stat("refusals");
      return fail("region", "The AI helper isn't available in your region right now, because the free service it runs on can't be used there. Everything else in Stackyard works.");
    }

    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim() || "unknown";
    const visitor = sha(`${c.salt}|${ip}`).slice(0, 32);

    let isJudge = false;
    if (r.judgeCode) {
      const hourKey = `badcode:${visitor}:${today}:${now.getUTCHours()}`;
      if ((await d.store.get(hourKey)) >= 5) return fail("limit", "Too many wrong access codes. Please try again in an hour.");
      const h = sha(c.salt + r.judgeCode);
      isJudge = c.judgeCodeHashes.some((x) => safeEqual(x, h));
      if (!isJudge) {
        await d.store.incr(hourKey, 3700);
        return fail("badcode", "That access code is not right.");
      }
    }

    // ---- limits ----
    const budgetKey = `budget:${today}`;
    const used = await d.store.get(budgetKey);
    const visitorCap = Math.floor((c.dailyBudget * (100 - c.judgeReservePct)) / 100);
    const quotaMsg = "The AI helper is resting until tomorrow (it resets at midnight Pacific Time). Everything else in Stackyard works.";
    if (used >= c.dailyBudget || (!isJudge && used >= visitorCap)) {
      await stat("refusals");
      return fail("quota", quotaMsg);
    }
    let genId = r.genId ?? "";
    if (r.attempt === 1) {
      if (!isJudge) {
        const n = await d.store.incr(`gen:${visitor}:${today}`, DAY);
        if (n > c.visitorDailyLimit) {
          await stat("refusals");
          return fail("limit", `You have used your ${c.visitorDailyLimit} AI requests for today. They come back at midnight Pacific Time. Everything else in Stackyard works.`);
        }
      }
      genId = randomUUID();
      await stat("started");
    } else if (!safeEqual(hmac(c.tokenSecret, `${genId}.${r.attempt}.${visitor}`), r.token ?? "")) {
      return fail("bad_request", "That request was not understood.", 400);
    }

    // ---- build the conversation ----
    const prep = prepare(r);
    if (!prep.ok) return fail("bad_request", prep.message, 400);
    const messages: ChatMessage[] = [{ role: "user", text: prep.userMsg }];
    if (r.feedback) messages.push({ role: "model", text: r.feedback.previous }, { role: "user", text: feedbackMessage(r.feedback.issues) });

    // ---- ask the model (primary, then fallback on quota) ----
    const call = async (model: string): Promise<ProviderResult> => {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), c.providerTimeoutMs);
      try {
        return await d.provider.generate({ system: systemFor(r.mode), messages, model, signal: ctl.signal });
      } finally {
        clearTimeout(t);
        await d.store.incr(budgetKey, DAY).catch(() => 0);
      }
    };
    let res = await call(c.primaryModel);
    if (res.kind === "quota" && c.fallbackModel && c.fallbackModel !== c.primaryModel) {
      await stat("fallback");
      res = await call(c.fallbackModel);
    }
    if (res.kind === "blocked") {
      await stat("blocks");
      await stat("failed");
      return fail("blocked", r.mode === "explain" || r.mode === "fix" ? "The AI helper can't help with that script." : "The AI helper can't help with that. Try describing your stack another way.");
    }
    if (res.kind === "quota") {
      await stat("failed");
      return fail("quota", quotaMsg);
    }
    if (res.kind === "unavailable") {
      await stat("failed");
      return fail("unavailable", "The AI helper didn't answer. Please try again in a moment. Everything else in Stackyard works.");
    }

    // ---- check what came back ----
    const checked = await checkAnswer(r, prep.base, res.text);
    if (checked.ok) {
      await stat("completed");
      await stat("attemptsTotal", r.attempt);
      if (r.attempt === 1) await stat("firstTry");
      return json(checked.body);
    }
    const { issues, kinds } = checked;
    for (const k of kinds) await stat(`vf_${k}`);
    if (r.attempt < MAX_ATTEMPTS) {
      const next = r.attempt + 1;
      return json({ ok: false, retry: true, issues: issues.slice(0, 10), previous: res.text.slice(0, 190_000), genId, token: hmac(c.tokenSecret, `${genId}.${next}.${visitor}`), attempt: next } satisfies GenerateResponse);
    }
    await stat("failed");
    await stat("attemptsTotal", r.attempt);
    return fail("failed", "The AI helper could not make a working result this time. Try again, or describe it in a different way.");
  } catch {
    return fail("unavailable", "Something went wrong on my side. Please try again in a moment. Everything else in Stackyard works.", 500);
  }
}

export async function handleStatus(_req: Request, d: Deps): Promise<Response> {
  const c = d.config;
  const now = d.now?.() ?? new Date();
  let state: StatusResponse["state"] = c.enabled ? "available" : "off";
  const stats: Record<string, number> = {};
  try {
    if (c.enabled) {
      const used = await d.store.get(`budget:${pacificDay(now)}`);
      if (used >= Math.floor((c.dailyBudget * (100 - c.judgeReservePct)) / 100)) state = "out_of_quota";
    }
    const days = Array.from({ length: 7 }, (_, i) => pacificDay(new Date(now.getTime() - i * 86400000)));
    await Promise.all(STAT_NAMES.map(async (n) => {
      let sum = 0;
      for (const day of days) sum += await d.store.get(`stat:${day}:${n}`);
      stats[n] = sum;
    }));
  } catch {
    /* statistics are optional */
  }
  return json({ state, mode: c.tier, stats } satisfies StatusResponse);
}
