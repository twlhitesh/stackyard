// What the app and the AI function say to each other.

import type { Stack } from "../model/types";

export type GenMode = "create" | "change";

export interface GenerateRequest {
  mode: GenMode;
  text: string;
  /** the open stack, for "change" (pictures removed) */
  stack?: unknown;
  /** the person confirmed they are 18 or older */
  adult: boolean;
  judgeCode?: string;
  /** 1, 2 or 3 */
  attempt: number;
  genId?: string;
  token?: string;
  feedback?: { issues: string[]; previous: string };
}

export type ErrorCode = "off" | "region" | "age" | "limit" | "quota" | "blocked" | "badcode" | "bad_request" | "failed" | "unavailable" | "origin";

export type GenerateResponse =
  | { ok: true; kind: "stack"; stack: Stack; attempts: number }
  | { ok: true; kind: "changes"; ops: unknown; summary: string; attempts: number }
  | { ok: false; retry: true; issues: string[]; previous: string; genId: string; token: string; attempt: number }
  | { ok: false; retry?: false; code: ErrorCode; message: string };

export interface StatusResponse {
  state: "available" | "out_of_quota" | "off";
  mode: "free" | "paid";
  stats: Record<string, number>;
}

export const MAX_REQUEST_TEXT = 2000;
export const MIN_CREATE_TEXT = 10;
export const MIN_CHANGE_TEXT = 3;
export const MAX_STACK_JSON_BYTES = 200 * 1024;
export const MAX_ATTEMPTS = 3;

export function validateRequest(body: unknown): { ok: true; req: GenerateRequest } | { ok: false; message: string } {
  const fail = (message: string) => ({ ok: false as const, message });
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("That request was not understood.");
  const b = body as Record<string, unknown>;
  if (b.mode !== "create" && b.mode !== "change") return fail("That request was not understood.");
  if (typeof b.text !== "string") return fail("Please describe what you want.");
  const t = b.text.trim();
  const min = b.mode === "create" ? MIN_CREATE_TEXT : MIN_CHANGE_TEXT;
  if (t.length < min) return fail(`Please write at least ${min} characters.`);
  if (t.length > MAX_REQUEST_TEXT) return fail(`Please keep it under ${MAX_REQUEST_TEXT.toLocaleString("en-US")} characters.`);
  const attempt = b.attempt === undefined ? 1 : b.attempt;
  if (typeof attempt !== "number" || !Number.isInteger(attempt) || attempt < 1 || attempt > MAX_ATTEMPTS) return fail("That request was not understood.");
  if (b.mode === "change") {
    if (typeof b.stack !== "object" || b.stack === null) return fail("There is no stack to change.");
    if (JSON.stringify(b.stack).length > MAX_STACK_JSON_BYTES) return fail("This stack is too big to send to the AI helper. Try a smaller change, or edit it by hand.");
  }
  let feedback: GenerateRequest["feedback"];
  if (b.feedback !== undefined) {
    const f = b.feedback as Record<string, unknown>;
    if (!f || !Array.isArray(f.issues) || typeof f.previous !== "string" || f.issues.length > 20 || f.issues.some((i) => typeof i !== "string" || i.length > 600) || f.previous.length > MAX_STACK_JSON_BYTES) return fail("That request was not understood.");
    feedback = { issues: f.issues as string[], previous: f.previous };
  }
  if (attempt > 1 && (!feedback || typeof b.genId !== "string" || typeof b.token !== "string")) return fail("That request was not understood.");
  return {
    ok: true,
    req: {
      mode: b.mode,
      text: t,
      stack: b.mode === "change" ? b.stack : undefined,
      adult: b.adult === true,
      judgeCode: typeof b.judgeCode === "string" ? b.judgeCode.slice(0, 100) : undefined,
      attempt,
      genId: typeof b.genId === "string" ? b.genId.slice(0, 64) : undefined,
      token: typeof b.token === "string" ? b.token.slice(0, 128) : undefined,
      feedback,
    },
  };
}
