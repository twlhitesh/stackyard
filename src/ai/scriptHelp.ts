// "Explain this script" and "Fix it": the checks shared by the app and the AI function.

import type { ObjectRef, Part, Stack } from "../model/types.js";
import { validateStack, type Issue } from "../validator/validate.js";

export const MAX_SCRIPT_CHARS = 30000;
export const MAX_EXPLAIN_SENTENCES = 5;
const MAX_EXPLAIN_CHARS = 1200;

const isInt = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x > 0 && x < 1e9;

/** A reference to an object, read from untrusted data. */
export function parseRef(x: unknown): ObjectRef | null {
  if (typeof x !== "object" || x === null) return null;
  const r = x as Record<string, unknown>;
  if (r.type === "stack") return { type: "stack" };
  if ((r.type === "card" || r.type === "background") && isInt(r.id)) return { type: r.type, id: r.id };
  if (r.type === "part" && isInt(r.id) && isInt(r.owner) && (r.layer === "card" || r.layer === "background")) return { type: "part", id: r.id, layer: r.layer, owner: r.owner };
  return null;
}

function findPart(stack: Stack, id: number): Part | undefined {
  for (const holder of [...stack.cards, ...stack.backgrounds]) {
    const p = holder.parts.find((x) => x.id === id);
    if (p) return p;
  }
  return undefined;
}

/** The script of an object, or undefined if the stack has no such object. */
export function getScript(stack: Stack, ref: ObjectRef): string | undefined {
  switch (ref.type) {
    case "stack":
      return stack.script;
    case "card":
      return stack.cards.find((c) => c.id === ref.id)?.script;
    case "background":
      return stack.backgrounds.find((b) => b.id === ref.id)?.script;
    case "part":
      return findPart(stack, ref.id)?.script;
  }
}

/** A copy of the stack with one object's script replaced, or null if the stack has no such object. */
export function withScript(stack: Stack, ref: ObjectRef, script: string): Stack | null {
  if (getScript(stack, ref) === undefined) return null;
  const copy = structuredClone(stack);
  switch (ref.type) {
    case "stack":
      copy.script = script;
      break;
    case "card":
      copy.cards.find((c) => c.id === ref.id)!.script = script;
      break;
    case "background":
      copy.backgrounds.find((b) => b.id === ref.id)!.script = script;
      break;
    case "part":
      findPart(copy, ref.id)!.script = script;
      break;
  }
  return copy;
}

/** A name for an object that reads like the ones in error messages, such as: button "Next". */
export function describeRef(stack: Stack, ref: ObjectRef): string {
  const named = (kind: string, name: string | undefined, id: number) => (name ? `${kind} "${name}"` : `${kind} id ${id}`);
  switch (ref.type) {
    case "stack":
      return `stack "${stack.name}"`;
    case "card":
      return named("card", stack.cards.find((c) => c.id === ref.id)?.name, ref.id);
    case "background":
      return named("background", stack.backgrounds.find((b) => b.id === ref.id)?.name, ref.id);
    case "part": {
      const p = findPart(stack, ref.id);
      return named(p?.kind ?? "part", p?.name, ref.id);
    }
  }
}

export const issueText = (i: Issue): string => `${i.where}${i.line ? `, line ${i.line}` : ""}: ${i.message}`;

/** Reasons an explanation can't be shown (at most five plain sentences). Empty list = fine. */
export function explanationProblems(text: string): string[] {
  const t = text.trim();
  if (!t) return ["The explanation was empty."];
  const out: string[] = [];
  if (t.length > MAX_EXPLAIN_CHARS) out.push(`The explanation is ${t.length} characters long, but the limit is ${MAX_EXPLAIN_CHARS}.`);
  const sentences = t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  if (sentences > MAX_EXPLAIN_SENTENCES) out.push(`The explanation has ${sentences} sentences, but the limit is ${MAX_EXPLAIN_SENTENCES}. Use at most ${MAX_EXPLAIN_SENTENCES} short sentences.`);
  if (/```|^\s*([-*#]|\d+[.)])\s/m.test(t)) out.push("Write plain sentences only: no lists, headings or code blocks.");
  return out;
}

export type FixCheck = { ok: true } | { ok: false; issues: Issue[] };

const keyOf = (i: Issue) => `${i.where}|${i.message}`;
const issuesOf = async (s: Stack) => new Map((await validateStack(s)).issues.map((i) => [keyOf(i), i]));

/**
 * Checks a corrected script with the Validator, on the whole stack (parse, unknown words, references, dry run).
 * A fix is refused if it adds a problem, or leaves a problem that belongs to the script being fixed.
 * Problems in other objects that were there before are not the fix's business.
 */
export async function checkFix(stack: Stack, ref: ObjectRef, script: string): Promise<FixCheck> {
  const own = (message: string): FixCheck => ({ ok: false, issues: [{ where: "the new script", kind: "style", message }] });
  const current = getScript(stack, ref);
  if (current === undefined) return own("That script is not in this stack.");
  if (!script.trim()) return own("The new script is empty.");
  if (script.length > MAX_SCRIPT_CHARS) return own(`The new script is longer than ${MAX_SCRIPT_CHARS.toLocaleString("en-US")} characters.`);
  if (script.trim() === current.trim()) return own("The new script is the same as the old one, so nothing was fixed.");
  const before = await issuesOf(stack);
  const withoutIt = await issuesOf(withScript(stack, ref, "")!);
  const after = await issuesOf(withScript(stack, ref, script)!);
  const bad = [...after].filter(([k]) => !before.has(k) || !withoutIt.has(k)).map(([, i]) => i);
  return bad.length ? { ok: false, issues: bad } : { ok: true };
}
