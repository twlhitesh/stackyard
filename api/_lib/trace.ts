// Langfuse observability for the AI function. Off unless LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set.
//
// Why no SDK: the function is a few `fetch` calls, and Langfuse's own OpenTelemetry endpoint takes plain OTLP/JSON
// (the older /ingestion API is retired on Langfuse Cloud on 2026-11-16). So this file builds spans by hand and
// posts them once per request. Scores use the scores API, which stays.
//
// Privacy: the handler promises that prompts, stacks and people are not stored. Tracing keeps that promise:
//   - always sent: timings, model names, token counts, cost, outcome, issue kinds, check coverage, a salted visitor hash
//   - sent only when LANGFUSE_CAPTURE_CONTENT=1 (off by default, and off in production):
//     the text of the request and the model's answer
// A failure here never changes what the person gets: every call is wrapped and bounded.

import { randomBytes } from "node:crypto";

export interface TraceConfig {
  enabled: boolean;
  baseUrl: string;
  publicKey: string;
  secretKey: string;
  /** Send prompt and answer text too. Off unless LANGFUSE_CAPTURE_CONTENT=1. */
  captureContent: boolean;
  environment: string;
  release: string;
  /** Deployment name (what the vendor calls our model, e.g. "writer") -> the real model name, so Langfuse can price it. */
  modelNames: Record<string, string>;
}

type Env = Record<string, string | undefined>;

export function readTraceConfig(env: Env): TraceConfig {
  const publicKey = env.LANGFUSE_PUBLIC_KEY ?? "";
  const secretKey = env.LANGFUSE_SECRET_KEY ?? "";
  return {
    enabled: !!(publicKey && secretKey) && env.LANGFUSE_ENABLED !== "false",
    baseUrl: (env.LANGFUSE_BASE_URL || "https://cloud.langfuse.com").replace(/\/+$/, ""),
    publicKey,
    secretKey,
    captureContent: env.LANGFUSE_CAPTURE_CONTENT === "1",
    environment: env.LANGFUSE_ENVIRONMENT || (env.VERCEL_ENV ?? "development"),
    release: env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "",
    modelNames: {
      [env.AZURE_TEXT_DEPLOYMENT || "writer"]: env.AZURE_TEXT_MODEL || "gpt-5-mini",
      [env.AZURE_ART_DEPLOYMENT || "art"]: env.AZURE_ART_MODEL || "FLUX.2-pro",
      [env.AZURE_EYE_DEPLOYMENT || "eye"]: env.AZURE_EYE_MODEL || "gpt-4.1-mini",
    },
  };
}

export type Scalar = string | number | boolean;

/** One finished step of a request. Times are milliseconds since 1970. */
export interface Step {
  name: string;
  /** "generation" shows model, tokens and cost in Langfuse; "tool" is a tool call; "span" is any other timed step */
  type?: "generation" | "span" | "event" | "tool" | "guardrail" | "evaluator";
  start: number;
  end: number;
  model?: string;
  /** output includes reasoning tokens; reasoning is the part of output spent thinking */
  usage?: { input?: number; output?: number; reasoning?: number };
  /** Settings sent to the model (reasoning effort, token limit) */
  params?: Record<string, string | number>;
  /** US dollars, when known */
  costUsd?: number;
  /** "ERROR" and "WARNING" make the step stand out in Langfuse */
  level?: "DEFAULT" | "WARNING" | "ERROR";
  message?: string;
  /** Small facts about the step (counts, kinds, ids). Never user text. */
  meta?: Record<string, Scalar>;
  /** User text and model text. Dropped unless content capture is on. */
  input?: unknown;
  output?: unknown;
}

export interface Tracer {
  /** Facts shared by every step: they become the trace's session, user and tags. */
  context(c: { sessionId?: string; userId?: string; tags?: string[]; }): void;
  step(s: Step): void;
  /** What the whole request was and what came back. Input is dropped unless content capture is allowed; output should be a short summary. */
  result(r: { input?: unknown; output?: unknown; meta?: Record<string, Scalar> }): void;
  /** A quality number attached to the whole request (1 or 0 for yes/no). */
  score(name: string, value: number, comment?: string): void;
  /** Sends everything. Never throws, and gives up after timeoutMs. */
  flush(timeoutMs?: number): Promise<void>;
}

export const noTrace: Tracer = { context() {}, step() {}, result() {}, score() {}, flush: async () => {} };

const hex = (bytes: number) => randomBytes(bytes).toString("hex");
const nano = (ms: number) => String(Math.round(ms * 1_000_000));

type OtlpValue = { stringValue: string } | { intValue: string } | { doubleValue: number } | { boolValue: boolean } | { arrayValue: { values: { stringValue: string }[] } };
const value = (v: Scalar | string[]): OtlpValue =>
  Array.isArray(v) ? { arrayValue: { values: v.map((s) => ({ stringValue: s })) } } : typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { boolValue: v } : Number.isInteger(v) ? { intValue: String(v) } : { doubleValue: v };
const json = (x: unknown) => JSON.stringify(x).slice(0, 190_000);

export function createTracer(cfg: TraceConfig, traceName: string, f: typeof fetch = fetch): Tracer {
  if (!cfg.enabled) return noTrace;
  const traceId = hex(16);
  const rootId = hex(8);
  const began = Date.now();
  const spans: unknown[] = [];
  const scores: { name: string; value: number; comment?: string }[] = [];
  let ctx: { sessionId?: string; userId?: string; tags?: string[]; } = {};
  let worst: "DEFAULT" | "WARNING" | "ERROR" = "DEFAULT";
  const rank = { DEFAULT: 0, WARNING: 1, ERROR: 2 } as const;
  let sent = false;
  let rootResult: { input?: unknown; output?: unknown; meta?: Record<string, Scalar> } = {};
  // "azure:writer" -> "gpt-5-mini"; "groq:openai/gpt-oss-120b" -> "openai/gpt-oss-120b"
  const modelName = (m?: string) => {
    if (!m) return undefined;
    const bare = m.includes(":") ? m.slice(m.indexOf(":") + 1) : m;
    return cfg.modelNames[bare] ?? bare;
  };

  const attrs = (o: Record<string, Scalar | string[] | undefined>) => Object.entries(o).flatMap(([key, v]) => (v === undefined || v === "" ? [] : [{ key, value: value(v) }]));
  const span = (id: string, parent: string | undefined, name: string, start: number, end: number, a: Record<string, Scalar | string[] | undefined>, level: string | undefined) => ({
    traceId,
    spanId: id,
    ...(parent ? { parentSpanId: parent } : {}),
    name,
    kind: 1,
    startTimeUnixNano: nano(start),
    endTimeUnixNano: nano(Math.max(end, start)),
    attributes: attrs(a),
    status: level === "ERROR" ? { code: 2 } : { code: 1 },
  });

  return {
    context(c) {
      ctx = { ...ctx, ...c };
    },
    step(s) {
      const content = cfg.captureContent;
      if (s.level && rank[s.level] > rank[worst]) worst = s.level;
      const meta: Record<string, Scalar | undefined> = {};
      for (const [k, v] of Object.entries(s.meta ?? {})) meta[`langfuse.observation.metadata.${k}`] = v;
      const usage = s.usage
        ? { input: s.usage.input ?? 0, output: s.usage.output ?? 0, total: (s.usage.input ?? 0) + (s.usage.output ?? 0), ...(s.usage.reasoning ? { output_reasoning_tokens: s.usage.reasoning } : {}) }
        : undefined;
      spans.push(
        span(hex(8), rootId, s.name, s.start, s.end, {
          "langfuse.observation.type": s.type ?? "span",
          "langfuse.observation.level": s.level,
          "langfuse.observation.status_message": s.message,
          "langfuse.observation.model.name": modelName(s.model),
          "langfuse.observation.model.parameters": s.params ? json(s.params) : undefined,
          "langfuse.observation.usage_details": usage ? json(usage) : undefined,
          "langfuse.observation.cost_details": s.costUsd !== undefined ? json({ total: s.costUsd }) : undefined,
          "langfuse.observation.input": content && s.input !== undefined ? json(s.input) : undefined,
          "langfuse.observation.output": content && s.output !== undefined ? json(s.output) : undefined,
          ...meta,
        }, s.level),
      );
    },
    result(r) {
      rootResult = { ...rootResult, ...r, meta: { ...rootResult.meta, ...r.meta } };
    },
    score(name, v, comment) {
      scores.push({ name, value: v, comment });
    },
    async flush(timeoutMs = 1500) {
      if (sent) return;
      sent = true;
      const end = Date.now();
      const content = cfg.captureContent;
      const rootMeta: Record<string, Scalar | undefined> = {};
      for (const [k, v] of Object.entries(rootResult.meta ?? {})) rootMeta[`langfuse.observation.metadata.${k}`] = v;
      const root = span(rootId, undefined, traceName, began, end, {
        ...rootMeta,
        "langfuse.observation.input": content && rootResult.input !== undefined ? json(rootResult.input) : undefined,
        "langfuse.observation.output": rootResult.output !== undefined ? json(rootResult.output) : undefined,
        "langfuse.observation.type": "span",
        "langfuse.observation.level": worst,
        "langfuse.trace.name": traceName,
        "langfuse.session.id": ctx.sessionId,
        "langfuse.user.id": ctx.userId,
        "langfuse.environment": cfg.environment,
        "langfuse.release": cfg.release,
        "langfuse.trace.tags": ctx.tags?.length ? ctx.tags : undefined,
      }, worst);
      const auth = `Basic ${Buffer.from(`${cfg.publicKey}:${cfg.secretKey}`).toString("base64")}`;
      const headers = { "content-type": "application/json", authorization: auth, "x-langfuse-ingestion-version": "4" };
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      try {
        const traceBody = {
          resourceSpans: [{
            // the environment is also a resource attribute so that every observation carries it, not only the root
            resource: { attributes: attrs({ "service.name": "stackyard-api", "deployment.environment.name": cfg.environment }) },
            scopeSpans: [{ scope: { name: "stackyard" }, spans: [root, ...spans] }],
          }],
        };
        await f(`${cfg.baseUrl}/api/public/otel/v1/traces`, { method: "POST", headers, body: JSON.stringify(traceBody), signal: ctl.signal });
        // scores need the trace to exist, so they go after it
        await Promise.all(
          scores.map((sc) =>
            f(`${cfg.baseUrl}/api/public/scores`, {
              method: "POST",
              headers,
              signal: ctl.signal,
              body: JSON.stringify({ traceId, name: sc.name, value: sc.value, dataType: "NUMERIC", comment: sc.comment, environment: cfg.environment }),
            }),
          ),
        );
      } catch {
        /* observability must never affect the person using Stackyard */
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
