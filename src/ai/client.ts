// The app's side of the AI conversation. It repeats the AI function up to 3 times and re-checks the result.

import { applyChanges, type ChangeResult } from "./changes";
import { MAX_ATTEMPTS, MAX_STACK_JSON_BYTES, type GenMode, type GenerateRequest, type GenerateResponse, type StatusResponse } from "./protocol";
import { loadStack } from "../model/schema";
import type { Stack } from "../model/types";

export type GenResult =
  | { ok: true; kind: "stack"; stack: Stack; attempts: number }
  | { ok: true; kind: "changes"; result: ChangeResult; attempts: number }
  | { ok: false; message: string; code?: string };

export const ADULT_KEY = "stackyard:adult";
export const JUDGE_KEY = "stackyard:judge";

export const isAdultConfirmed = (): boolean => {
  try {
    return localStorage.getItem(ADULT_KEY) === "1";
  } catch {
    return false;
  }
};
export const confirmAdult = (): void => {
  try {
    localStorage.setItem(ADULT_KEY, "1");
  } catch {
    /* stays unconfirmed */
  }
};
export const getJudgeCode = (): string => {
  try {
    return sessionStorage.getItem(JUDGE_KEY) ?? "";
  } catch {
    return "";
  }
};
export const setJudgeCode = (code: string): void => {
  try {
    if (code) sessionStorage.setItem(JUDGE_KEY, code);
    else sessionStorage.removeItem(JUDGE_KEY);
  } catch {
    /* ignore */
  }
};

export async function fetchStatus(): Promise<StatusResponse | null> {
  try {
    const r = await fetch("/api/status", { cache: "no-store" });
    if (!r.ok) return null;
    return (await r.json()) as StatusResponse;
  } catch {
    return null;
  }
}

export function stackForAi(stack: Stack): Stack {
  const copy = structuredClone(stack);
  for (const b of copy.backgrounds) delete b.picture;
  for (const c of copy.cards) delete c.picture;
  return copy;
}

const UNREACHABLE = "I couldn't reach the AI helper. Check your connection and try again. Everything else in Stackyard works.";

export async function runGeneration(opts: { mode: GenMode; text: string; stack?: Stack; onStage: (s: string) => void; signal: AbortSignal }): Promise<GenResult> {
  let body: GenerateRequest = { mode: opts.mode, text: opts.text, stack: opts.stack ? stackForAi(opts.stack) : undefined, adult: isAdultConfirmed(), judgeCode: getJudgeCode() || undefined, attempt: 1 };
  if (body.stack && JSON.stringify(body.stack).length > MAX_STACK_JSON_BYTES) return { ok: false, message: "This stack is too big to send to the AI helper. Try a smaller change, or edit it by hand.", code: "bad_request" };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    opts.onStage(attempt === 1 ? "Writing the cards and scripts" : `Pressing every button again (attempt ${attempt} of ${MAX_ATTEMPTS})`);
    let res: Response;
    try {
      res = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: opts.signal });
    } catch (e) {
      if ((e as Error).name === "AbortError") return { ok: false, message: "Cancelled. Nothing was changed.", code: "cancelled" };
      return { ok: false, message: UNREACHABLE, code: "unavailable" };
    }
    let data: GenerateResponse;
    try {
      data = (await res.json()) as GenerateResponse;
    } catch {
      return { ok: false, message: UNREACHABLE, code: "unavailable" };
    }
    if (data.ok) {
      opts.onStage("Checking the result");
      if (data.kind === "stack") {
        const checked = loadStack(JSON.parse(JSON.stringify(data.stack)));
        return checked.ok ? { ok: true, kind: "stack", stack: checked.stack, attempts: data.attempts } : { ok: false, message: "The AI's answer didn't pass my final check. Please try again.", code: "failed" };
      }
      try {
        const result = applyChanges(opts.stack!, data.ops);
        return { ok: true, kind: "changes", result, attempts: data.attempts };
      } catch {
        return { ok: false, message: "The AI's change didn't fit your stack. Please try again.", code: "failed" };
      }
    }
    if (!("retry" in data) || !data.retry) return { ok: false, message: "message" in data ? data.message : UNREACHABLE, code: "code" in data ? data.code : undefined };
    body = { ...body, attempt: data.attempt, genId: data.genId, token: data.token, feedback: { issues: data.issues, previous: data.previous } };
    opts.onStage("Found a few problems. Asking the AI to fix them");
  }
  return { ok: false, message: "The AI helper could not make a working result this time. Try again, or describe it in a different way.", code: "failed" };
}
