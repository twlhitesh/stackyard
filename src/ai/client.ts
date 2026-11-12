// The app's side of the AI conversation. It repeats the AI function up to 3 times and re-checks the result.

import { applyChanges, type ChangeResult } from "./changes";
import { MAX_ATTEMPTS, MAX_STACK_JSON_BYTES, type ArtJob, type DrawRequest, type DrawResponse, type GenMode, type GenerateRequest, type GenerateResponse } from "./protocol";
import { loadStack } from "../model/schema";
import type { ObjectRef, Picture, Stack } from "../model/types";
import type { Coverage } from "../validator/dryRun";
import { checkFix, describeRef, explanationProblems, withScript } from "./scriptHelp";

export type GenResult =
  | { ok: true; kind: "stack"; stack: Stack; attempts: number; coverage?: Coverage; pictures?: number; planned?: number; pictureProblem?: string }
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

export { fetchStatus } from "./status";

export function stackForAi(stack: Stack): Stack {
  const copy = structuredClone(stack);
  for (const b of copy.backgrounds) delete b.picture;
  for (const c of copy.cards) delete c.picture;
  return copy;
}

const UNREACHABLE = "Couldn't reach the AI. Check your connection and try again. Everything else in Stackyard works.";
const GAVE_UP = "The AI couldn't make a working result this time. Try again, or describe it another way.";

type Success = Extract<GenerateResponse, { ok: true }>;
type Accept<T> = (data: Success) => T | Promise<T>;

/**
 * Talk to the AI function, repeating up to 3 times with the problems it reports (Requirement 18).
 * `accept` turns a successful answer into the caller's result, re-checking it on this side.
 */
async function converse<T extends { ok: boolean }>(first: GenerateRequest, opts: { onStage: (s: string) => void; signal: AbortSignal; firstStage: string }, accept: Accept<T>): Promise<T | { ok: false; message: string; code?: string }> {
  let body = first;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    opts.onStage(attempt === 1 ? opts.firstStage : `Checking the app again (attempt ${attempt} of ${MAX_ATTEMPTS})`);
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
      return accept(data);
    }
    if (!("retry" in data) || !data.retry) return { ok: false, message: "message" in data ? data.message : UNREACHABLE, code: "code" in data ? data.code : undefined };
    body = { ...body, attempt: data.attempt, genId: data.genId, token: data.token, feedback: { issues: data.issues, previous: data.previous } };
    opts.onStage("The checker found problems. Asking the AI to fix them");
  }
  return { ok: false, message: GAVE_UP, code: "failed" };
}

export interface GenOptions {
  onStage: (s: string) => void;
  signal: AbortSignal;
  /** the stack has arrived and these cards will get pictures */
  onPlan?: (stack: Stack, cards: number[]) => void;
  /** one picture came back (null: it could not be drawn) */
  onPicture?: (card: number, picture: Picture | null) => void;
}

export async function runGeneration(opts: GenOptions & { mode: GenMode; text: string; stack?: Stack }): Promise<GenResult> {
  const body: GenerateRequest = { mode: opts.mode, text: opts.text, stack: opts.stack ? stackForAi(opts.stack) : undefined, adult: isAdultConfirmed(), judgeCode: getJudgeCode() || undefined, attempt: 1 };
  if (body.stack && JSON.stringify(body.stack).length > MAX_STACK_JSON_BYTES) return { ok: false, message: "This stack is too big to send to the AI. Try a smaller change, or edit it by hand.", code: "bad_request" };
  return converse<GenResult>(body, { ...opts, firstStage: "Writing the cards and scripts" }, async (data) => {
    if (data.kind === "stack") {
      const checked = loadStack(JSON.parse(JSON.stringify(data.stack)));
      if (!checked.ok) return { ok: false, message: "The AI's answer failed Stackyard's final check. Try again.", code: "failed" };
      const why: { text?: string } = {};
      const drawn = data.art?.length && data.genId ? await drawPictures(checked.stack, data.art, data.genId, body, opts, why) : null;
      const stack = drawn ?? checked.stack;
      return { ok: true, kind: "stack", stack, attempts: data.attempts, coverage: data.coverage, pictures: drawn ? stack.cards.filter((c) => c.picture).length : 0, planned: data.art?.length ?? 0, pictureProblem: why.text };
    }
    if (data.kind !== "changes") return { ok: false, message: GAVE_UP, code: "failed" };
    try {
      return { ok: true, kind: "changes", result: applyChanges(opts.stack!, data.ops), attempts: data.attempts };
    } catch {
      return { ok: false, message: "The AI's change didn't fit your stack. Try again.", code: "failed" };
    }
  });
}

/**
 * Draw the pictures the AI planned, all at once, and put them on a copy of the stack. A picture that fails is
 * simply left out: the stack works without it. Moved hotspot buttons only change position, never scripts, and
 * the result goes through loadStack again before anyone sees it.
 */
/** `why` gets the first reason the server gave for not drawing a picture, so the person is told instead of left guessing. */
async function drawPictures(stack: Stack, jobs: ArtJob[], genId: string, gen: GenerateRequest, opts: GenOptions, why: { text?: string } = {}): Promise<Stack | null> {
  let done = 0;
  const say = () => opts.onStage(jobs.length === 1 ? "Drawing the picture" : `Drawing the pictures (${done} of ${jobs.length} done)`);
  say();
  opts.onPlan?.(stack, jobs.map((j) => j.card));
  const wait = (ms: number) => new Promise<void>((ok) => {
    const t = setTimeout(ok, ms);
    opts.signal.addEventListener("abort", () => (clearTimeout(t), ok()), { once: true });
  });
  const drawOne = async (job: ArtJob): Promise<Extract<DrawResponse, { ok: true }> | null> => {
    const req: DrawRequest = { job, genId, adult: gen.adult, judgeCode: gen.judgeCode };
    // The illustrator takes 15 pictures a minute. When it says it is busy, wait for the minute to roll over and ask
    // again; a picture that did not come back gets two more tries. Money limits and refusals are final.
    for (let attempt = 0; attempt < 6 && !opts.signal.aborted; attempt++) {
      try {
        const r = await fetch("/api/draw", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req), signal: opts.signal });
        const d = (await r.json()) as DrawResponse;
        if (d.ok) return d;
        if (d.code === "busy") await wait(9000 + Math.random() * 4000);
        else if (d.code === "unavailable" && attempt < 2) await wait(2500);
        else {
          why.text ??= d.message;
          return null;
        }
      } catch {
        if (opts.signal.aborted) return null;
        await wait(2500);
      }
    }
    return null;
  };
  // three at a time, so a stack of 12 fits inside the illustrator's minute without many turn-aways
  const results: (Extract<DrawResponse, { ok: true }> | null)[] = new Array(jobs.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, async () => {
    while (next < jobs.length && !opts.signal.aborted) {
      const i = next++;
      const job = jobs[i]!;
      results[i] = await drawOne(job);
      done++;
      opts.onPicture?.(job.card, results[i]?.picture ?? null);
      say();
    }
  }));
  // stopped while drawing: the stack is already written and checked, so it keeps the pictures that came back
  const copy = structuredClone(stack);
  let any = false;
  for (const d of results) {
    const card = d && copy.cards.find((c) => c.id === d.card);
    if (!d || !card) continue;
    card.picture = d.picture;
    for (const b of d.boxes) {
      const p = card.parts.find((x) => x.id === b.part);
      if (p && p.kind === "button") p.rect = b.rect;
    }
    any = true;
  }
  if (!any) return null;
  const checked = loadStack(JSON.parse(JSON.stringify(copy)));
  return checked.ok ? checked.stack : null;
}

export type HelpResult =
  | { ok: true; kind: "explanation"; explanation: string }
  | { ok: true; kind: "fix"; script: string; summary: string }
  | { ok: false; message: string; code?: string };

export interface HelpOptions {
  kind: "explain" | "fix";
  /** the object that owns the script */
  ref: ObjectRef;
  /** the script as the person sees it now */
  script: string;
  /** what went wrong (fix) */
  problem?: string;
  stack: Stack;
  onStage: (s: string) => void;
  signal: AbortSignal;
}

/** "Explain this script" and "Fix it" (Requirement 33). Both go through the same function and limits as generation. */
export async function runScriptHelp(opts: HelpOptions): Promise<HelpResult> {
  const { kind, ref, script, stack } = opts;
  const explain = kind === "explain";
  const body: GenerateRequest = { mode: kind, text: "", adult: isAdultConfirmed(), judgeCode: getJudgeCode() || undefined, attempt: 1, script, label: describeRef(stack, ref), ...(explain ? {} : { stack: stackForAi(stack), target: ref, problem: opts.problem ?? "" }) };
  if (body.stack && JSON.stringify(body.stack).length > MAX_STACK_JSON_BYTES) return { ok: false, message: "This stack is too big to send to the AI. Try a smaller change, or edit it by hand.", code: "bad_request" };
  return converse<HelpResult>(body, { ...opts, firstStage: explain ? "Reading the script" : "Looking for the mistake" }, async (data) => {
    if (data.kind === "explanation") {
      const text = data.explanation.trim();
      return explanationProblems(text).length ? { ok: false, message: GAVE_UP, code: "failed" } : { ok: true, kind: "explanation", explanation: text };
    }
    if (data.kind !== "fix") return { ok: false, message: GAVE_UP, code: "failed" };
    // the same check the function made, run again here before a person sees the fix
    const checked = await checkFix(withScript(stack, ref, script) ?? stack, ref, data.script);
    return checked.ok ? { ok: true, kind: "fix", script: data.script, summary: data.summary } : { ok: false, message: "The AI's fix failed Stackyard's final check. Try again.", code: "failed" };
  });
}
