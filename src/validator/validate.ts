// Checks a whole stack before an author sees it. Runs anywhere (no browser needed).

import type { Handler } from "../interpreter/ast.js";
import { BUILTIN_NAMES } from "../interpreter/builtins.js";
import { SOUND_NAMES } from "../interpreter/host.js";
import { parseScript } from "../interpreter/parser.js";
import { EFFECTS, PROP_NAMES, parseEffectWords } from "../interpreter/runner.js";
import { nestingDepth, walkHandler } from "../interpreter/walk.js";
import type { ObjectRef, Stack } from "../model/types.js";
import { dryRun, type Coverage, type StackCheck } from "./dryRun.js";

export type { Coverage, StackCheck };

export interface Issue {
  where: string;
  line?: number;
  message: string;
  kind: "limit" | "syntax" | "unknown" | "reference" | "runtime" | "style" | "check";
}

export interface ValidateOptions {
  /** Extra size and style limits for AI-written stacks (Requirement 18.6). */
  aiLimits?: boolean;
  dryRun?: boolean;
  /** Also press every button in order on one copy, twice, and run `checks`. Default: on for AI-written stacks, off otherwise,
   *  so opening an old file or a play link is never refused for something only the stricter pass would find. */
  thorough?: boolean;
  /** Tests that go with the stack (see StackCheck). Only run in the thorough pass. */
  checks?: StackCheck[];
}

export interface ValidationResult {
  ok: boolean;
  issues: Issue[];
  /** What the dry run really covered. Absent when it did not run (a mistake was found first, or dryRun was off). */
  coverage?: Coverage;
}

const MAX_ISSUES = 10;
const FN_NAMES = ["date", "time", "seconds", "secs", "ticks", "result", "target", "itemdelimiter", ...BUILTIN_NAMES];

export interface ScriptOwner {
  label: string;
  script: string;
  ref: ObjectRef;
  visibleButton: boolean;
  cardId: number | null;
}

function owners(stack: Stack): ScriptOwner[] {
  const out: ScriptOwner[] = [{ label: "the stack script", script: stack.script, ref: { type: "stack" }, visibleButton: false, cardId: null }];
  stack.backgrounds.forEach((b, i) => {
    out.push({ label: b.name ? `background "${b.name}"` : `background ${i + 1}`, script: b.script, ref: { type: "background", id: b.id }, visibleButton: false, cardId: null });
    for (const p of b.parts) out.push({ label: `${p.kind} ${p.name ? `"${p.name}"` : `id ${p.id}`} on ${b.name ? `background "${b.name}"` : `background ${i + 1}`}`, script: p.script, ref: { type: "part", id: p.id, layer: "background", owner: b.id }, visibleButton: p.kind === "button" && p.visible, cardId: stack.cards.find((c) => c.background === b.id)?.id ?? null });
  });
  stack.cards.forEach((c, i) => {
    const cl = c.name ? `card "${c.name}"` : `card ${i + 1}`;
    out.push({ label: cl, script: c.script, ref: { type: "card", id: c.id }, visibleButton: false, cardId: c.id });
    for (const p of c.parts) out.push({ label: `${p.kind} ${p.name ? `"${p.name}"` : `id ${p.id}`} on ${cl}`, script: p.script, ref: { type: "part", id: p.id, layer: "card", owner: c.id }, visibleButton: p.kind === "button" && p.visible, cardId: c.id });
  });
  return out;
}

export async function validateStack(stack: Stack, opts: ValidateOptions = {}): Promise<ValidationResult> {
  const issues: Issue[] = [];
  const add = (i: Issue) => {
    if (issues.length < MAX_ISSUES && !issues.some((x) => x.where === i.where && x.message === i.message)) issues.push(i);
  };
  const all = owners(stack);

  if (opts.aiLimits) {
    if (stack.cards.length > 20) add({ where: "the stack", kind: "limit", message: `The stack has ${stack.cards.length} cards, but the limit is 20.` });
    for (const c of stack.cards) if (c.parts.length > 25) add({ where: c.name ? `card "${c.name}"` : `card id ${c.id}`, kind: "limit", message: `This card has ${c.parts.length} parts, but the limit is 25.` });
  }

  const handlers = new Map<string, { o: ScriptOwner; handlers: Handler[]; commentLines: Set<number> }>();
  for (const o of all) {
    if (!o.script.trim()) continue;
    const r = parseScript(o.script);
    if (!r.ok) {
      for (const e of r.errors.slice(0, 3)) add({ where: o.label, line: e.line, kind: "syntax", message: e.message });
      continue;
    }
    handlers.set(o.label, { o, handlers: r.script.handlers, commentLines: r.script.commentLines });
    if (opts.aiLimits) {
      // blank lines between handlers make a script easier to read, so they do not count
      const lines = o.script.split("\n").filter((l) => l.trim() !== "").length;
      if (lines > 60) add({ where: o.label, kind: "limit", message: `This script has ${lines} lines (not counting blank ones), but the limit is 60.` });
      for (const h of r.script.handlers) {
        if (h.endLine - h.line + 1 > 25) add({ where: o.label, line: h.line, kind: "limit", message: `The handler \`${h.name}\` is ${h.endLine - h.line + 1} lines long, but the limit is 25.` });
        if (nestingDepth(h.body) > 3) add({ where: o.label, line: h.line, kind: "limit", message: `The handler \`${h.name}\` nests blocks more than 3 levels deep.` });
        if (!r.script.commentLines.has(h.line + 1)) add({ where: o.label, line: h.line, kind: "style", message: `The first line of \`${h.name}\` must be a comment that says in plain words what it does, like \`-- go to the next card\`.` });
      }
    }
  }

  // names the stack defines itself
  const onNames = new Set<string>();
  const fnNames = new Set<string>();
  for (const { handlers: hs } of handlers.values()) for (const h of hs) (h.kind === "on" ? onNames : fnNames).add(h.name.toLowerCase());

  const partCounts = (kind: string) => Math.max(0, ...stack.cards.map((c) => c.parts.filter((p) => p.kind === kind).length), ...stack.backgrounds.map((b) => b.parts.filter((p) => p.kind === kind).length));
  const allParts = [...stack.cards.flatMap((c) => c.parts), ...stack.backgrounds.flatMap((b) => b.parts)];

  for (const { o, handlers: hs } of handlers.values()) {
    for (const h of hs) {
      walkHandler(h, {
        stmt(s) {
          if (s.k === "callCmd" && !onNames.has(s.name.toLowerCase())) add({ where: o.label, line: s.line, kind: "unknown", message: `The command \`${s.name}\` is not in the Language_Reference and no handler named \`${s.name}\` exists.` });
          if (s.k === "set" && !PROP_NAMES.includes(s.prop)) add({ where: o.label, line: s.line, kind: "unknown", message: `\`${s.prop}\` is not a property Stackyard knows.` });
          if (s.k === "play" && s.sound.k === "str" && !SOUND_NAMES.includes(s.sound.v.toLowerCase())) add({ where: o.label, line: s.line, kind: "unknown", message: `There is no sound called "${s.sound.v}". The sounds are: ${SOUND_NAMES.join(", ")}.` });
          if (s.k === "visual" && !EFFECTS.includes(parseEffectWords(s.words).effect)) add({ where: o.label, line: s.line, kind: "unknown", message: `"${s.words}" is not a visual effect Stackyard knows.` });
          if (s.k === "go" && s.target.how === "card" && s.target.value.k === "num" && s.target.by === "number") {
            const n = Number(s.target.value.v);
            if (n < 1 || n > stack.cards.length) add({ where: o.label, line: s.line, kind: "reference", message: `There is no card number ${s.target.value.v}. The stack has ${stack.cards.length} cards.` });
          }
          if (s.k === "go" && s.target.how === "card" && s.target.value.k === "str" && !stack.cards.some((c) => c.name.toLowerCase() === (s.target as { value: { v: string } }).value.v.toLowerCase())) add({ where: o.label, line: s.line, kind: "reference", message: `There is no card named "${s.target.value.v}".` });
        },
        expr(e, line) {
          if (e.k === "call" && !fnNames.has(e.name.toLowerCase()) && !BUILTIN_NAMES.includes(e.name.toLowerCase())) add({ where: o.label, line, kind: "unknown", message: `The function \`${e.name}\` is not in the Language_Reference and no \`function ${e.name}\` exists.` });
          if (e.k === "fn" && !FN_NAMES.includes(e.name)) add({ where: o.label, line, kind: "unknown", message: `\`the ${e.name}\` is not something Stackyard knows.` });
          if (e.k === "prop" && !PROP_NAMES.includes(e.name)) add({ where: o.label, line, kind: "unknown", message: `\`the ${e.name}\` is not a property Stackyard knows.` });
        },
        objRef(r, line) {
          if ((r.how !== "name" && r.how !== "number" && r.how !== "id") || !r.value || (r.value.k !== "str" && r.value.k !== "num")) return;
          const v = r.value.v;
          let ok = true;
          if (r.kind === "button" || r.kind === "field") {
            const pool = allParts.filter((p) => p.kind === r.kind);
            ok = r.how === "name" || r.value.k === "str" ? pool.some((p) => p.name.toLowerCase() === v.toLowerCase()) : r.how === "id" ? pool.some((p) => String(p.id) === v) : partCounts(r.kind) >= Number(v) && Number(v) >= 1;
          } else if (r.kind === "card" || r.kind === "background") {
            const pool = r.kind === "card" ? stack.cards : stack.backgrounds;
            ok = r.value.k === "str" ? pool.some((c) => c.name.toLowerCase() === v.toLowerCase()) : r.how === "id" ? pool.some((c) => String(c.id) === v) : Number(v) >= 1 && Number(v) <= pool.length;
          }
          if (!ok) add({ where: o.label, line, kind: "reference", message: `There is no ${r.kind} ${r.value.k === "str" ? `named "${v}"` : r.how === "id" ? `with id ${v}` : `number ${v}`} in this stack.` });
        },
      });
    }
  }

  let coverage: Coverage | undefined;
  if (issues.length === 0 && opts.dryRun !== false) coverage = await dryRun(stack, all, add, { thorough: opts.thorough ?? opts.aiLimits === true, checks: opts.checks ?? [] });
  return { ok: issues.length === 0, issues, coverage };
}
