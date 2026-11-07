// What each kind of request asks the model, and how its answer is checked before anyone sees it.
// create and change build stacks. explain and fix work on one script (Requirement 33).

import { applyChanges } from "../../src/ai/changes";
import { AiFormatError, stackFromAi, stackToAi } from "../../src/ai/format";
import { changeMessage, createMessage, explainMessage, fixMessage } from "../../src/ai/prompts";
import type { GenerateRequest, GenerateResponse } from "../../src/ai/protocol";
import { checkFix, explanationProblems, issueText, withScript } from "../../src/ai/scriptHelp";
import { loadStack } from "../../src/model/schema";
import type { Stack } from "../../src/model/types";
import { validateStack } from "../../src/validator/validate";

type Success = Extract<GenerateResponse, { ok: true }>;
export type Prepared = { ok: true; base: Stack | null; userMsg: string } | { ok: false; message: string };
export type Checked = { ok: true; body: Success } | { ok: false; issues: string[]; kinds: Set<string> };

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export function parseModelJson(text: string): unknown {
  let t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf("{");
    const b = t.lastIndexOf("}");
    if (a >= 0 && b > a) {
      t = t.slice(a, b + 1);
      return JSON.parse(t);
    }
    throw new Error("not json");
  }
}

/** The first message to the model, and the stack it is about (for change and fix, with the script as the person sees it). */
export function prepare(r: GenerateRequest): Prepared {
  if (r.mode === "create") return { ok: true, base: null, userMsg: createMessage(r.text) };
  if (r.mode === "explain") return { ok: true, base: null, userMsg: explainMessage(r.label ?? "", r.script!) };
  const loaded = loadStack(r.stack);
  if (!loaded.ok) return { ok: false, message: "That stack could not be read." };
  if (r.mode === "change") return { ok: true, base: loaded.stack, userMsg: changeMessage(r.text, JSON.stringify(stackToAi(loaded.stack))) };
  const base = withScript(loaded.stack, r.target!, r.script!);
  if (!base) return { ok: false, message: "That script could not be found in the stack." };
  return { ok: true, base, userMsg: fixMessage(r.label ?? "", r.script!, r.problem ?? "", JSON.stringify(stackToAi(base))) };
}

const pass = (body: Success): Checked => ({ ok: true, body });
const problems = (issues: string[], kind: string): Checked => ({ ok: false, issues, kinds: new Set([kind]) });

async function checkCreate(r: GenerateRequest, parsed: unknown): Promise<Checked> {
  const stack = stackFromAi(parsed);
  const val = await validateStack(stack, { aiLimits: true });
  if (val.ok) return pass({ ok: true, kind: "stack", stack, attempts: r.attempt });
  return { ok: false, issues: val.issues.map(issueText), kinds: new Set(val.issues.map((i) => i.kind)) };
}

async function checkChange(r: GenerateRequest, base: Stack, parsed: unknown): Promise<Checked> {
  const changed = applyChanges(base, parsed);
  const baseline = new Set((await validateStack(base)).issues.map((i) => `${i.where}|${i.message}`));
  const val = await validateStack(changed.stack);
  const fresh = val.issues.filter((i) => !baseline.has(`${i.where}|${i.message}`));
  if (fresh.length === 0) return pass({ ok: true, kind: "changes", ops: parsed, summary: changed.summary, attempts: r.attempt });
  return { ok: false, issues: fresh.map(issueText), kinds: new Set(fresh.map((i) => i.kind)) };
}

function checkExplain(r: GenerateRequest, parsed: unknown): Checked {
  const text = isObject(parsed) ? parsed.explanation : undefined;
  if (typeof text !== "string") throw new AiFormatError('Answer with one JSON object that has a text field named "explanation".');
  const found = explanationProblems(text);
  return found.length ? problems(found, "format") : pass({ ok: true, kind: "explanation", explanation: text.trim(), attempts: r.attempt });
}

async function checkFixAnswer(r: GenerateRequest, base: Stack, parsed: unknown): Promise<Checked> {
  const script = isObject(parsed) ? parsed.script : undefined;
  if (typeof script !== "string") throw new AiFormatError('Answer with one JSON object that has a text field named "script" holding the complete corrected script.');
  const clean = script.replace(/\r\n/g, "\n");
  const res = await checkFix(base, r.target!, clean);
  if (!res.ok) return { ok: false, issues: res.issues.map(issueText), kinds: new Set(res.issues.map((i) => i.kind)) };
  const summary = isObject(parsed) && typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 400) : "";
  return pass({ ok: true, kind: "fix", script: clean, summary, attempts: r.attempt });
}

/** Read the model's answer and check it. Anything that does not pass comes back as plain-English problems. */
export async function checkAnswer(r: GenerateRequest, base: Stack | null, text: string): Promise<Checked> {
  try {
    const parsed = parseModelJson(text);
    if (r.mode === "create") return await checkCreate(r, parsed);
    if (r.mode === "change") return await checkChange(r, base!, parsed);
    if (r.mode === "explain") return checkExplain(r, parsed);
    return await checkFixAnswer(r, base!, parsed);
  } catch (e) {
    return problems([e instanceof AiFormatError ? e.message : "The answer was not valid JSON in the expected shape. Answer with one JSON object only."], "format");
  }
}
