// Checks a whole stack before an author sees it. Runs anywhere (no browser needed).

import type { Handler } from "../interpreter/ast";
import { BUILTIN_NAMES } from "../interpreter/builtins";
import { HeadlessHost, SOUND_NAMES } from "../interpreter/host";
import { parseScript } from "../interpreter/parser";
import { EFFECTS, PROP_NAMES, Runner, parseEffectWords } from "../interpreter/runner";
import { HyperTalkError } from "../interpreter/values";
import { nestingDepth, walkHandler } from "../interpreter/walk";
import type { ObjectRef, Stack } from "../model/types";

export interface Issue {
  where: string;
  line?: number;
  message: string;
  kind: "limit" | "syntax" | "unknown" | "reference" | "runtime" | "style";
}

export interface ValidateOptions {
  /** Extra size and style limits for AI-written stacks (Requirement 18.6). */
  aiLimits?: boolean;
  dryRun?: boolean;
}

export interface ValidationResult {
  ok: boolean;
  issues: Issue[];
}

const MAX_ISSUES = 10;
const FN_NAMES = ["date", "time", "seconds", "secs", "ticks", "result", "target", "itemdelimiter", ...BUILTIN_NAMES];

interface ScriptOwner {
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
      const lines = o.script.split("\n").length;
      if (lines > 60) add({ where: o.label, kind: "limit", message: `This script has ${lines} lines, but the limit is 60.` });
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

  if (issues.length === 0 && opts.dryRun !== false) await dryRun(stack, all, add);
  return { ok: issues.length === 0, issues };
}

async function dryRun(stack: Stack, all: ScriptOwner[], add: (i: Issue) => void): Promise<void> {
  const started = Date.now();
  const attempt = async (label: string, startCard: number, msg: string, to: ObjectRef, openStack = false) => {
    if (Date.now() - started > 8000) return;
    const copy: Stack = structuredClone(stack);
    const runner = new Runner(copy, new HeadlessHost(), startCard);
    runner.statementLimit = 100000;
    try {
      if (openStack) await runner.run("openStack", { type: "stack" });
      await runner.run(msg, to);
    } catch (e) {
      if (e instanceof HyperTalkError) add({ where: e.objectName || label, line: e.line, kind: "runtime", message: `When ${label}: ${e.message}${e.stopped && e.message.includes("too long") ? " (a loop may never end)" : ""}` });
      else throw e;
    }
  };
  const first = stack.cards[0]!.id;
  await attempt("the stack opens", first, "openCard", { type: "card", id: first }, true);
  for (const [i, c] of stack.cards.entries()) await attempt(`card ${c.name ? `"${c.name}"` : i + 1} opens`, c.id, "openCard", { type: "card", id: c.id });
  for (const o of all) if (o.visibleButton && o.cardId !== null) await attempt(`${o.label} is clicked`, o.cardId, "mouseUp", o.ref);
}
