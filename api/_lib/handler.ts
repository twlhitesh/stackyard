// The AI function. One call = one attempt; the app repeats up to 3 times, passing the problems back.
// Nothing about prompts, stacks or people is stored or logged: only daily counters.

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { MAX_ATTEMPTS, validateDrawRequest, validateRequest, type ArtJob, type DrawResponse, type ErrorCode, type GenerateRequest, type GenerateResponse, type StatusResponse } from "../../src/ai/protocol.js";
import { feedbackMessage, systemFor } from "../../src/ai/prompts.js";
import { artKey, type DrawResult, type Spot } from "./art.js";
import type { AiConfig } from "./config.js";
import type { Picture, Rect } from "../../src/model/types.js";
import { checkAnswer, prepare } from "./modes.js";
import type { AIProvider, ChatMessage, ProviderResult } from "./provider.js";
import type { CounterStore } from "./store.js";
import { createTracer } from "./trace.js";

export interface Deps {
  config: AiConfig;
  store: CounterStore;
  provider: AIProvider;
  /** draws one card picture; missing when pictures are not set up */
  draw?: (prompt: string, spots: Spot[], signal: AbortSignal) => Promise<DrawResult>;
  now?: () => Date;
}

const DAY = 48 * 3600;
/** The lifetime picture total has to outlast the whole event. */
const TOTAL_TTL = 400 * 24 * 3600;
/** Present (for 90 s) after the primary model failed fast; requests skip it meanwhile. Kept in the store so every server instance agrees. */
const PRIMARY_DOWN_KEY = "primary-down";
const STAT_NAMES = ["started", "completed", "failed", "firstTry", "attemptsTotal", "fallback", "blocks", "refusals", "vf_syntax", "vf_unknown", "vf_reference", "vf_runtime", "vf_limit", "vf_style", "vf_format", "pictures", "pictureCache", "pictureFail"];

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

/** A visitor is a salted hash of the address; the address itself is never stored. */
function visitorId(req: Request, c: AiConfig): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim() || "unknown";
  return sha(`${c.salt}|${ip}`).slice(0, 32);
}

/** Proof that this AI function planned this picture for this visitor, so /api/draw can't be used to draw anything else. */
function artTicket(c: AiConfig, genId: string, visitor: string, a: Pick<ArtJob, "card" | "prompt" | "spots">): string {
  return hmac(c.tokenSecret, `art|${genId}|${visitor}|${a.card}|${artKey(a.prompt, a.spots)}`);
}

/**
 * The token that lets a build continue on its next attempt. It covers the feedback the app sends back (the checker's
 * problems and the model's earlier answer), so the app can pass them on but cannot change them: they go into the
 * model's conversation, and only this function may write there.
 */
function retryToken(c: AiConfig, genId: string, attempt: number, visitor: string, feedback: GenerateRequest["feedback"]): string {
  return hmac(c.tokenSecret, `retry|${genId}|${attempt}|${visitor}|${sha(JSON.stringify([feedback?.issues, feedback?.previous]))}`);
}

/** One stable, verb-first name per kind of request, so Langfuse can group them. */
const STEP_NAME: Record<GenerateRequest["mode"], string> = { create: "write-stack", change: "change-stack", explain: "explain-script", fix: "fix-script" };

export async function handleGenerate(req: Request, d: Deps): Promise<Response> {
  const c = d.config;
  const now = d.now?.() ?? new Date();
  const today = pacificDay(now);
  const stat = (name: string, by = 1) => (async () => { for (let i = 0; i < by; i++) await d.store.incr(`stat:${today}:${name}`, 8 * DAY).catch(() => 0); })();
  const tr = createTracer(c.trace, "ask-helper");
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
    const visitor = visitorId(req, c);

    // ---- limits ----
    const budgetKey = `budget:${today}`;
    const quotaMsg = "The AI helper is resting until tomorrow (it resets at midnight Pacific Time). Everything else in Stackyard works.";
    if ((await d.store.get(budgetKey)) >= c.dailyBudget) {
      await stat("refusals");
      return fail("quota", quotaMsg);
    }
    let genId = r.genId ?? "";
    if (r.attempt === 1) {
      // a new build is the expensive thing to repeat, so each visitor gets a generous hourly allowance of them
      if ((await d.store.incr(`rate:${visitor}:${Math.floor(now.getTime() / 3_600_000)}`, 2 * 3600)) > c.hourlyBuildsPerVisitor) {
        await stat("refusals");
        return fail("limit", "That is a lot of requests in one hour. Please wait a little and try again. Everything else in Stackyard works.");
      }
      genId = randomUUID();
      await stat("started");
    } else if (!safeEqual(retryToken(c, genId, r.attempt, visitor, r.feedback), r.token ?? "")) {
      return fail("bad_request", "That request was not understood.", 400);
    }
    tr.context({ sessionId: genId, userId: visitor, tags: [r.mode] });

    // ---- build the conversation ----
    const prep = prepare(r);
    if (!prep.ok) return fail("bad_request", prep.message, 400);
    const messages: ChatMessage[] = [{ role: "user", text: prep.userMsg }];
    if (r.feedback) messages.push({ role: "model", text: r.feedback.previous }, { role: "user", text: feedbackMessage(r.feedback.issues) });

    // ---- ask the model (primary, then fallback on quota or when the primary does not answer) ----
    // With a fallback, the primary gets primaryTimeoutMs (90 s by default) and the fallback only what is left of 57 s.
    const system = systemFor(r.mode);
    tr.result({ input: { mode: r.mode, request: r.text || r.script || "" }, meta: { mode: r.mode, attempt: r.attempt, tier: c.tier } });
    const hasFallback = !!c.fallbackModel && c.fallbackModel !== c.primaryModel;
    const call = async (model: string, timeoutMs: number): Promise<ProviderResult> => {
      // the call is paid for when it starts: counting first keeps simultaneous requests from all slipping under the limit
      if ((await d.store.incr(budgetKey, DAY)) > c.dailyBudget) return { kind: "quota" };
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), timeoutMs);
      const t0 = Date.now();
      let out: ProviderResult | undefined;
      try {
        out = await d.provider.generate({ system, messages, model, signal: ctl.signal });
        return out;
      } finally {
        clearTimeout(t);
        const result = out?.kind ?? "aborted";
        tr.step({
          name: STEP_NAME[r.mode],
          type: "generation",
          start: t0,
          end: Date.now(),
          model,
          params: { reasoning_effort: "low", max_completion_tokens: 12000, response_format: "json_object" },
          usage: out?.kind === "text" ? out.usage : undefined,
          level: result === "text" ? undefined : "WARNING",
          message: result === "text" ? undefined : result,
          meta: { mode: r.mode, attempt: r.attempt, result, fallback: model === c.fallbackModel },
          input: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role === "model" ? "assistant" : "user", content: m.text }))],
          output: out?.kind === "text" ? { role: "assistant", content: out.text } : undefined,
        });
      }
    };
    // If the primary is down (it failed fast, not just slowly), go straight to the fallback for a minute and a half
    // instead of making every retry wait out the same stall. (Per server instance; a cold start tries the primary again.)
    const started = Date.now();
    const skipPrimary = hasFallback && (await d.store.get(PRIMARY_DOWN_KEY).catch(() => 0)) > 0;
    let res: ProviderResult = skipPrimary ? { kind: "unavailable" } : await call(c.primaryModel, hasFallback ? Math.min(c.providerTimeoutMs, c.primaryTimeoutMs) : c.providerTimeoutMs);
    // a slow answer to a big request is not an outage, so only a quick failure benches the primary
    if (!skipPrimary && res.kind === "unavailable" && hasFallback && Date.now() - started < 15_000) await d.store.incr(PRIMARY_DOWN_KEY, 90).catch(() => 0);
    // the whole request must end inside the function's 120 s: the fallback gets whatever time is left, if that is enough to answer
    const left = 115_000 - (Date.now() - started);
    if (hasFallback && (res.kind === "quota" || res.kind === "unavailable") && left >= 8_000) {
      await stat("fallback");
      res = await call(c.fallbackModel, Math.min(c.providerTimeoutMs, left));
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
    const maxPictures = c.art.enabled && d.draw ? c.art.maxPicturesPerStack : 0;
    const checkStart = Date.now();
    const checked = await checkAnswer(r, prep.base, res.text, maxPictures);
    const cov = checked.ok && checked.body.kind === "stack" ? checked.body.coverage : undefined;
    tr.step({
      name: "check-stack",
      type: "guardrail",
      start: checkStart,
      end: Date.now(),
      level: checked.ok ? undefined : "WARNING",
      message: checked.ok ? undefined : [...checked.kinds].join(", "),
      meta: {
        passed: checked.ok,
        attempt: r.attempt,
        ...(checked.ok ? {} : { issueCount: checked.issues.length, issueKinds: [...checked.kinds].join(",") }),
        ...(cov ? { buttonsTotal: cov.buttonsTotal, buttonsRun: cov.buttonsRun, checksTotal: cov.checksTotal, checksPassed: cov.checksPassed, complete: cov.complete } : {}),
      },
      output: checked.ok ? undefined : checked.issues,
    });
    tr.result({
      output: checked.ok
        ? { passed: true, kind: checked.body.kind, attempt: r.attempt, ...(cov ? { buttons: `${cov.buttonsRun}/${cov.buttonsTotal}`, checks: `${cov.checksPassed}/${cov.checksTotal}` } : {}) }
        : { passed: false, attempt: r.attempt, issueKinds: [...checked.kinds], willRetry: r.attempt < MAX_ATTEMPTS },
    });
    if (checked.ok) {
      tr.score("validated", 1);
      tr.score("first_try", r.attempt === 1 ? 1 : 0);
      tr.score("attempts", r.attempt);
      if (cov && cov.buttonsTotal > 0) tr.score("button_coverage", cov.buttonsRun / cov.buttonsTotal);
      await stat("completed");
      await stat("attemptsTotal", r.attempt);
      if (r.attempt === 1) await stat("firstTry");
      const body = checked.body;
      if (body.kind === "stack" && body.art?.length) {
        body.genId = genId;
        body.art = body.art.map((a) => ({ ...a, ticket: artTicket(c, genId, visitor, a) }));
      }
      return json(body);
    }
    const { issues, kinds } = checked;
    for (const k of kinds) await stat(`vf_${k}`);
    if (r.attempt < MAX_ATTEMPTS) {
      const next = r.attempt + 1;
      const feedback = { issues: issues.slice(0, 10), previous: res.text.slice(0, 190_000) };
      return json({ ok: false, retry: true, ...feedback, genId, token: retryToken(c, genId, next, visitor, feedback), attempt: next } satisfies GenerateResponse);
    }
    tr.score("validated", 0, [...kinds].join(","));
    await stat("failed");
    await stat("attemptsTotal", r.attempt);
    return fail("failed", "The AI helper could not make a working result this time. Try again, or describe it in a different way.");
  } catch (e) {
    console.error("generate failed:", e instanceof Error ? e.message : "unknown error"); // never the request: prompts are not logged
    return fail("unavailable", "Something went wrong on my side. Please try again in a moment. Everything else in Stackyard works.", 500);
  } finally {
    await tr.flush();
  }
}

const PICTURE_CACHE_SECONDS = 30 * 24 * 3600;
const failDraw = (code: ErrorCode, message: string, status = 200) => json({ ok: false, code, message } satisfies DrawResponse, status);

/**
 * Draws one card picture that /api/generate planned. Pictures cost real money, so this is fenced:
 * a signed ticket, a daily dollar budget (public visitors get only a share of it), a daily picture count
 * per visitor, and a cache so the same picture is never paid for twice.
 */
export async function handleDraw(req: Request, d: Deps): Promise<Response> {
  const c = d.config;
  const now = d.now?.() ?? new Date();
  const today = pacificDay(now);
  const stat = (name: string) => d.store.incr(`stat:${today}:${name}`, 8 * DAY).catch(() => 0);
  const tr = createTracer(c.trace, "draw-picture");
  try {
    if (req.method !== "POST") return failDraw("bad_request", "That request was not understood.", 405);
    if (!originOk(req, c)) return failDraw("origin", "This request did not come from the Stackyard page.", 403);
    const raw = await req.text();
    if (raw.length > 20_000) return failDraw("bad_request", "That request is too big.", 413);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return failDraw("bad_request", "That request was not understood.", 400);
    }
    const v = validateDrawRequest(body);
    if (!v.ok) return failDraw("bad_request", v.message, 400);
    const { job, genId } = v.req;
    if (!c.enabled || !c.art.enabled || !d.draw) return failDraw("off", "Pictures are turned off right now. The stack works without them.");

    const visitor = visitorId(req, c);
    if (!safeEqual(artTicket(c, genId, visitor, job), job.ticket)) return failDraw("bad_request", "That request was not understood.", 400);
    tr.context({ sessionId: genId, userId: visitor, tags: ["draw"] });

    tr.result({ input: { prompt: job.prompt, spots: job.spots.map((s) => s.what) }, meta: { card: job.card, spots: job.spots.length } });
    const key = `pic:${artKey(job.prompt, job.spots)}`;
    const cached = await d.store.getText?.(key).catch(() => null);
    if (cached) {
      try {
        const hit = JSON.parse(cached) as { picture: Picture; boxes: { what: string; rect: Rect }[] };
        // boxes are cached by what they show, then matched to this stack's buttons
        const byWhat = new Map(job.spots.map((s) => [s.what.toLowerCase(), s.part]));
        const boxes = hit.boxes.flatMap((b) => (byWhat.has(b.what) ? [{ part: byWhat.get(b.what)!, rect: b.rect }] : []));
        tr.result({ output: { drawn: true, cached: true } });
        await stat("pictureCache");
        tr.step({ name: "reuse-picture", type: "event", start: Date.now(), end: Date.now(), meta: { card: job.card, spots: job.spots.length, cached: true } });
        return json({ ok: true, card: job.card, picture: hit.picture, boxes, cached: true } satisfies DrawResponse);
      } catch {
        /* a broken cache entry is simply redrawn */
      }
    }

    // ---- money: the shared daily and lifetime dollar budgets (kept in thousandths of a dollar) ----
    const cost = Math.round((c.art.pictureUsd + (job.spots.length ? c.art.lookUsd : 0)) * 1000);
    // The cost is reserved before drawing and handed back if nothing is drawn, so simultaneous requests can't overshoot a limit.
    const usdKey = `artusd:${today}`;
    const totalKey = "artusd:total";
    const tomorrow = "The AI has used today's pictures (they come back at midnight Pacific Time). The stack works without them, and you can import your own picture into any card.";
    const reserve = async (key: string, ttl: number, limit: number): Promise<boolean> => {
      if ((await d.store.incr(key, ttl, cost)) <= limit) return true;
      await d.store.incr(key, ttl, -cost);
      return false;
    };
    const refundDay = () => d.store.incr(usdKey, DAY, -cost).catch(() => 0);
    const refundAll = async () => {
      await refundDay();
      await d.store.incr(totalKey, TOTAL_TTL, -cost).catch(() => 0);
    };
    // each ticket gets a few tries (the illustrator turns some away when it is busy), even without a cache
    if ((await d.store.incr(`ticket:${job.ticket.slice(0, 32)}`, DAY)) > 6) return failDraw("limit", "That picture was already drawn.");
    if (!(await reserve(usdKey, DAY, Math.floor(c.art.dailyUsd * 1000)))) {
      await stat("refusals");
      return failDraw("quota", tomorrow);
    }
    if (!(await reserve(totalKey, TOTAL_TTL, Math.floor(c.art.totalUsd * 1000)))) {
      await refundDay();
      await stat("refusals");
      return failDraw("quota", "The AI has used all the pictures it is allowed. The stack works without them, and you can import your own picture into any card.");
    }

    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 50_000);
    let res: DrawResult;
    const t0 = Date.now();
    try {
      res = await d.draw(job.prompt, job.spots, ctl.signal);
    } catch (e) {
      await refundAll();
      throw e;
    } finally {
      clearTimeout(t);
    }
    tr.step({
      name: "draw-picture",
      type: "generation",
      start: t0,
      end: Date.now(),
      model: c.art.artDeployment,
      // the picture is billed per image; this is the same dollar figure that fences the daily budget
      costUsd: res.kind === "ok" ? cost / 1000 : undefined,
      level: res.kind === "ok" ? undefined : "WARNING",
      message: res.kind === "ok" ? undefined : res.kind,
      meta: { card: job.card, spots: job.spots.length, result: res.kind, cached: false, ...(res.kind === "ok" ? { hotspots: res.drawn.boxes.length } : {}) },
      input: { prompt: job.prompt, spots: job.spots.map((s) => s.what) },
    });
    tr.result({ output: { drawn: res.kind === "ok", result: res.kind, ...(res.kind === "ok" ? { hotspots: res.drawn.boxes.length } : {}) } });
    if (res.kind !== "ok") {
      await refundAll();
      await stat("pictureFail");
      if (res.kind === "blocked") return failDraw("blocked", "The picture for this card couldn't be drawn. The stack works without it.");
      if (res.kind === "quota") return failDraw("quota", tomorrow);
      if (res.kind === "busy") return failDraw("busy", "The illustrator is busy. Trying again in a moment.");
      return failDraw("unavailable", "The picture didn't come back. The stack works without it.");
    }
    await stat("pictures");
    const whatOf = new Map(job.spots.map((s) => [s.part, s.what.toLowerCase()]));
    await d.store.setText?.(key, JSON.stringify({ picture: res.drawn.picture, boxes: res.drawn.boxes.map((b) => ({ what: whatOf.get(b.part) ?? "", rect: b.rect })) }), PICTURE_CACHE_SECONDS).catch(() => undefined);
    return json({ ok: true, card: job.card, picture: res.drawn.picture, boxes: res.drawn.boxes, cached: false } satisfies DrawResponse);
  } catch (e) {
    console.error("draw failed:", e instanceof Error ? e.message : "unknown error");
    return failDraw("unavailable", "Something went wrong while drawing. The stack works without the picture.", 500);
  } finally {
    await tr.flush();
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
      if (used >= c.dailyBudget) state = "out_of_quota";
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
  // the practice AI (STACKYARD_FAKE_AI=1, local only) says so, so nobody mistakes its test quiz for the real AI
  const practice = c.primaryModel.startsWith("fake:") || undefined;
  return json({ state, mode: c.tier, stats, practice } satisfies StatusResponse);
}
