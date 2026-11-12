// What the app and the AI function say to each other.

import type { ObjectRef, Picture, Rect, Stack } from "../model/types.js";
import type { Coverage } from "../validator/dryRun.js";
import { MAX_SCRIPT_CHARS, parseRef } from "./scriptHelp.js";

/** create and change build stacks. explain and fix work on one script (Requirement 33). */
export type GenMode = "create" | "change" | "explain" | "fix";

export interface GenerateRequest {
  mode: GenMode;
  text: string;
  /** the open stack, for "change" and "fix" (pictures removed) */
  stack?: unknown;
  /** the person confirmed they are 18 or older */
  adult: boolean;
  judgeCode?: string;
  /** 1, 2 or 3 */
  attempt: number;
  genId?: string;
  token?: string;
  feedback?: { issues: string[]; previous: string };
  /** explain and fix: the script as the person sees it now, and a name for its object such as `button "Next"` */
  script?: string;
  label?: string;
  /** fix: the object that owns the script */
  target?: ObjectRef;
  /** fix: what went wrong, in the words the person saw */
  problem?: string;
}

export type ErrorCode = "off" | "region" | "age" | "limit" | "quota" | "blocked" | "badcode" | "bad_request" | "failed" | "unavailable" | "origin" | "busy";

/** One card picture to draw after the stack arrives. The ticket proves the AI function planned it. */
export interface ArtJob {
  card: number;
  prompt: string;
  spots: { part: number; what: string }[];
  ticket: string;
}

export interface DrawRequest {
  job: ArtJob;
  genId: string;
  adult: boolean;
  judgeCode?: string;
}

export type DrawResponse =
  | { ok: true; card: number; picture: Picture; boxes: { part: number; rect: Rect }[]; cached: boolean }
  | { ok: false; code: ErrorCode; message: string };

export type GenerateResponse =
  | { ok: true; kind: "stack"; stack: Stack; attempts: number; coverage?: Coverage; art?: ArtJob[]; genId?: string }
  | { ok: true; kind: "changes"; ops: unknown; summary: string; attempts: number }
  | { ok: true; kind: "explanation"; explanation: string; attempts: number }
  | { ok: true; kind: "fix"; script: string; summary: string; attempts: number }
  | { ok: false; retry: true; issues: string[]; previous: string; genId: string; token: string; attempt: number }
  | { ok: false; retry?: false; code: ErrorCode; message: string };

export interface StatusResponse {
  state: "available" | "out_of_quota" | "off";
  mode: "free" | "paid";
  stats: Record<string, number>;
  /** the local practice AI is on: it answers every request with the same test quiz */
  practice?: boolean;
}

export const MAX_REQUEST_TEXT = 2000;
export const MIN_CREATE_TEXT = 10;
export const MIN_CHANGE_TEXT = 3;
export const MAX_STACK_JSON_BYTES = 200 * 1024;
export const MAX_ATTEMPTS = 3;

type Fail = { ok: false; message: string };
type Rec = Record<string, unknown>;
const NOT_UNDERSTOOD = "That request was not understood.";
const TOO_BIG_STACK = "This stack is too big to send to the AI helper. Try a smaller change, or edit it by hand.";

/** The text of a create or change request. Explain and fix have no free text. */
function readText(b: Rec): { ok: true; text: string } | Fail {
  if (b.mode === "explain" || b.mode === "fix") return { ok: true, text: "" };
  if (typeof b.text !== "string") return { ok: false, message: "Please describe what you want." };
  const t = b.text.trim();
  const min = b.mode === "create" ? MIN_CREATE_TEXT : MIN_CHANGE_TEXT;
  if (t.length < min) return { ok: false, message: `Please write at least ${min} characters.` };
  if (t.length > MAX_REQUEST_TEXT) return { ok: false, message: `Please keep it under ${MAX_REQUEST_TEXT.toLocaleString("en-US")} characters.` };
  return { ok: true, text: t };
}

/** change and fix carry the open stack. */
function readStack(b: Rec, noStack: string): string | null {
  if (typeof b.stack !== "object" || b.stack === null) return noStack;
  return JSON.stringify(b.stack).length > MAX_STACK_JSON_BYTES ? TOO_BIG_STACK : null;
}

type ScriptFields = Pick<GenerateRequest, "script" | "label" | "target" | "problem">;

/** explain and fix carry one script, a name for its object and, for fix, the object's address and the problem. */
function readScriptFields(b: Rec): { ok: true; fields: ScriptFields } | Fail {
  const verb = b.mode === "explain" ? "explain" : "fix";
  if (typeof b.script !== "string" || !b.script.trim()) return { ok: false, message: `There is no script to ${verb}.` };
  if (b.script.length > MAX_SCRIPT_CHARS) return { ok: false, message: `This script is longer than ${MAX_SCRIPT_CHARS.toLocaleString("en-US")} characters, which is the most I can look at.` };
  const label = typeof b.label === "string" ? b.label.slice(0, 200) : "";
  if (b.mode === "explain") return { ok: true, fields: { script: b.script, label } };
  const target = parseRef(b.target);
  if (!target) return { ok: false, message: NOT_UNDERSTOOD };
  return { ok: true, fields: { script: b.script, label, target, problem: typeof b.problem === "string" ? b.problem.slice(0, 600) : "" } };
}

function readFeedback(b: Rec): GenerateRequest["feedback"] | Fail | undefined {
  if (b.feedback === undefined) return undefined;
  const f = b.feedback as Rec;
  if (!f || !Array.isArray(f.issues) || typeof f.previous !== "string" || f.issues.length > 20 || f.issues.some((i) => typeof i !== "string" || i.length > 600) || f.previous.length > MAX_STACK_JSON_BYTES) return { ok: false, message: NOT_UNDERSTOOD };
  return { issues: f.issues as string[], previous: f.previous };
}

/** Check a draw request at the trust boundary. The ticket is checked by the function. */
export function validateDrawRequest(body: unknown): { ok: true; req: DrawRequest } | Fail {
  const bad: Fail = { ok: false, message: NOT_UNDERSTOOD };
  if (typeof body !== "object" || body === null || Array.isArray(body)) return bad;
  const b = body as Rec;
  const j = b.job as Rec | undefined;
  if (!j || typeof j !== "object" || typeof b.genId !== "string" || b.genId.length > 64) return bad;
  if (!Number.isInteger(j.card) || typeof j.prompt !== "string" || j.prompt.length > 600 || typeof j.ticket !== "string" || j.ticket.length > 128 || !Array.isArray(j.spots) || j.spots.length > 10) return bad;
  const spots: ArtJob["spots"] = [];
  for (const s of j.spots as unknown[]) {
    const r = s as Rec;
    if (!r || !Number.isInteger(r.part) || typeof r.what !== "string" || r.what.length > 80) return bad;
    spots.push({ part: r.part as number, what: r.what });
  }
  return {
    ok: true,
    req: { job: { card: j.card as number, prompt: j.prompt, spots, ticket: j.ticket }, genId: b.genId, adult: b.adult === true, judgeCode: typeof b.judgeCode === "string" ? b.judgeCode.slice(0, 100) : undefined },
  };
}

export function validateRequest(body: unknown): { ok: true; req: GenerateRequest } | Fail {
  const fail = (message: string): Fail => ({ ok: false, message });
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail(NOT_UNDERSTOOD);
  const b = body as Rec;
  const mode = b.mode;
  if (mode !== "create" && mode !== "change" && mode !== "explain" && mode !== "fix") return fail(NOT_UNDERSTOOD);
  const text = readText(b);
  if (!text.ok) return text;
  const attempt = b.attempt === undefined ? 1 : b.attempt;
  if (typeof attempt !== "number" || !Number.isInteger(attempt) || attempt < 1 || attempt > MAX_ATTEMPTS) return fail(NOT_UNDERSTOOD);
  const stackProblem = mode === "change" ? readStack(b, "There is no stack to change.") : mode === "fix" ? readStack(b, "There is no stack to fix.") : null;
  if (stackProblem) return fail(stackProblem);
  const script = mode === "explain" || mode === "fix" ? readScriptFields(b) : null;
  if (script && !script.ok) return script;
  const feedback = readFeedback(b);
  if (feedback && "ok" in feedback) return feedback;
  if (attempt > 1 && (!feedback || typeof b.genId !== "string" || typeof b.token !== "string")) return fail(NOT_UNDERSTOOD);
  return {
    ok: true,
    req: {
      mode,
      text: text.text,
      stack: mode === "change" || mode === "fix" ? b.stack : undefined,
      adult: b.adult === true,
      judgeCode: typeof b.judgeCode === "string" ? b.judgeCode.slice(0, 100) : undefined,
      attempt,
      genId: typeof b.genId === "string" ? b.genId.slice(0, 64) : undefined,
      token: typeof b.token === "string" ? b.token.slice(0, 128) : undefined,
      feedback,
      ...(script?.ok ? script.fields : {}),
    },
  };
}
