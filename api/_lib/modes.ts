// What each kind of request asks the model, and how its answer is checked before anyone sees it.
// create and change build stacks. explain and fix work on one script (Requirement 33).

import { applyChanges } from "../../src/ai/changes.js";
import { normalizeSymbols, repairGlobals } from "./repair.js";
import { AiFormatError, artPlanFromAi, checksFromAi, stackFromAi, stackToAi } from "../../src/ai/format.js";
import { changeMessage, createMessage, explainMessage, fixMessage } from "../../src/ai/prompts.js";
import type { GenerateRequest, GenerateResponse } from "../../src/ai/protocol.js";
import { checkFix, explanationProblems, issueText, withScript } from "../../src/ai/scriptHelp.js";
import { loadStack } from "../../src/model/schema.js";
import type { Stack } from "../../src/model/types.js";
import { validateStack } from "../../src/validator/validate.js";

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

const hits = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Models often put a visible button on top of a text field. Rather than spend a retry, move the button just
 * above the field (or below it, if there is no room). Only positions change; invisible hotspot buttons stay.
 */
export function tidyLayout(stack: Stack): void {
  for (const holder of [...stack.backgrounds, ...stack.cards]) {
    const bg = "background" in holder ? stack.backgrounds.find((b) => b.id === holder.background) : undefined;
    const fields = [...holder.parts, ...(bg?.parts ?? [])].filter((p) => p.kind === "field" && p.visible && p.style !== "transparent");
    for (const b of holder.parts) {
      if (b.kind !== "button" || !b.visible || b.style === "transparent") continue;
      for (const f of fields) {
        if (!hits(b.rect, f.rect)) continue;
        const above = f.rect.y - b.rect.h - 6;
        const below = f.rect.y + f.rect.h + 6;
        b.rect.y = above >= 0 ? above : Math.min(342 - b.rect.h, below);
      }
    }
  }
}

const WHEN: Record<string, string> = {
  mouseup: "when this is clicked",
  mousedown: "when the mouse goes down here",
  mouseenter: "when the pointer arrives",
  mouseleave: "when the pointer leaves",
  opencard: "when this card opens",
  closecard: "when this card closes",
  openstack: "when the stack opens",
  closestack: "when the stack closes",
  openbackground: "when this background opens",
  closebackground: "when this background closes",
  keydown: "when a key is pressed",
  openfield: "when someone starts typing here",
  closefield: "when someone finishes typing here",
  returninfield: "when Return is pressed in this field",
};

/**
 * The checker wants a plain-words comment as the first line of every handler. It is a style rule, so when a model
 * forgets it the comment is added here instead of spending a whole retry.
 */
/** global a b c with no commas is a common slip; HyperTalk wants global a, b, c. */
export function fixGlobals(script: string): string {
  return script.replace(/^(\s*global)\s+([A-Za-z_]\w*(?:[ \t,]+[A-Za-z_]\w*)*)[ \t]*$/gim, (_m, kw: string, names: string) => `${kw} ${names.split(/[ \t,]+/).filter(Boolean).join(", ")}`);
}

export function addMissingComments(script: string): string {
  const lines = script.split("\n");
  const out: string[] = [];
  lines.forEach((line, i) => {
    out.push(line);
    const m = /^(\s*)(on|function)\s+([A-Za-z_]\w*)/i.exec(line);
    if (!m || /^\s*--/.test(lines[i + 1] ?? "")) return;
    const name = m[3]!;
    const words = name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
    out.push(`${m[1]}  -- ${WHEN[name.toLowerCase()] ?? words}`);
  });
  return out.join("\n");
}

export function tidyScripts(stack: Stack): void {
  const each = (fn: (s: string) => string) => {
    stack.script = fn(stack.script);
    for (const h of [...stack.backgrounds, ...stack.cards]) {
      h.script = fn(h.script);
      for (const p of h.parts) p.script = fn(p.script);
    }
  };
  each(normalizeSymbols);
  each(fixGlobals);
  repairGlobals(stack);
  each(addMissingComments);
}

async function checkCreate(r: GenerateRequest, parsed: unknown, maxPictures: number): Promise<Checked> {
  const stack = stackFromAi(parsed);
  tidyLayout(stack);
  tidyScripts(stack);
  const checks = checksFromAi(parsed);
  let val = await validateStack(stack, { aiLimits: true, checks });
  // The AI's own tests are guesses about its stack. On a later attempt, if the scripts are fine and only those guesses
  // are wrong, keep the stack and leave the wrong tests out, saying so in the report.
  if (!val.ok && r.attempt >= 2 && val.issues.every((i) => i.kind === "check")) {
    const dropped = val.issues.length;
    const again = await validateStack(stack, { aiLimits: true });
    if (again.ok && again.coverage) {
      again.coverage.notes = [...(again.coverage.notes ?? []), `The AI wrote ${dropped} test${dropped === 1 ? "" : "s"} of its own that did not match what the stack does, so ${dropped === 1 ? "it was" : "they were"} left out. Every button was still pressed.`];
      val = again;
    }
  }
  // tickets are signed by the handler; pictures never change scripts, so they need no second check
  const art = maxPictures > 0 ? artPlanFromAi(parsed, stack, maxPictures).map((a) => ({ ...a, ticket: "" })) : [];
  if (val.ok) return pass({ ok: true, kind: "stack", stack, attempts: r.attempt, coverage: val.coverage, ...(art.length ? { art } : {}) });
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
export async function checkAnswer(r: GenerateRequest, base: Stack | null, text: string, maxPictures = 0): Promise<Checked> {
  try {
    const parsed = parseModelJson(text);
    if (r.mode === "create") return await checkCreate(r, parsed, maxPictures);
    if (r.mode === "change") return await checkChange(r, base!, parsed);
    if (r.mode === "explain") return checkExplain(r, parsed);
    return await checkFixAnswer(r, base!, parsed);
  } catch (e) {
    return problems([e instanceof AiFormatError ? e.message : "The answer was not valid JSON in the expected shape. Answer with one JSON object only."], "format");
  }
}
