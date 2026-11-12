// Presses the buttons of a stack on copies of it and says, in numbers, how much was actually checked.
//
// Three passes:
//   1. each card is opened, and each visible button is pressed on its own fresh copy that was opened the way a person
//      opens a stack (does it crash?)
//   2. (thorough) one copy is kept: every visible button is pressed in card order, twice, so state carries from one
//      press to the next (a score after several answers, "Next" on the last card)
//   3. (thorough) the checks the author or the AI wrote: a few presses, then "this field should say that"
//
// Nothing is skipped silently. Whatever was not run is counted in the Coverage, and the words shown to a person come
// from the Coverage (see coverageLine), so "every button was pressed" is only ever said when it is true.

import { HeadlessHost } from "../interpreter/host.js";
import { Runner, type Located } from "../interpreter/runner.js";
import { HyperTalkError } from "../interpreter/values.js";
import type { Card, Part, Stack } from "../model/types.js";
import type { Issue, ScriptOwner } from "./validate.js";

/** A tiny test: do a few things, then look at one field. */
export interface StackCheck {
  /** `press button "Right"`, `press button "Next" on card "Q1"`, `go to card "Q2"` or `type "Mars" into field "Answer"` */
  do: string[];
  expect: { field: string; equals?: string; contains?: string };
}

export interface Coverage {
  /** visible buttons in the stack, and how many were pressed on their own */
  buttonsTotal: number;
  buttonsRun: number;
  /** presses planned and made in the in-order pass (every button, twice); 0 when that pass was not asked for */
  sequenceTotal: number;
  sequenceRun: number;
  /** checks that could be run, and how many passed */
  checksTotal: number;
  checksPassed: number;
  /** plain-English reasons anything was left out */
  notes: string[];
  /** everything that was planned was run */
  complete: boolean;
}

export const emptyCoverage = (): Coverage => ({ buttonsTotal: 0, buttonsRun: 0, sequenceTotal: 0, sequenceRun: 0, checksTotal: 0, checksPassed: 0, notes: [], complete: false });

const BUDGET_MS = 10000;
const STATEMENTS = 100000;

/** The stack without its pictures (they cannot change what a script does), so each copy is cheap. */
function lean(stack: Stack): Stack {
  const strip = <T extends { picture?: unknown }>(x: T): T => {
    const { picture: _picture, ...rest } = x;
    return rest as T;
  };
  return structuredClone({ ...stack, cards: stack.cards.map(strip), backgrounds: stack.backgrounds.map(strip) }) as Stack;
}

const fresh = (base: Stack, startCard?: number): Runner => {
  const r = new Runner(structuredClone(base), new HeadlessHost(), startCard);
  r.statementLimit = STATEMENTS;
  return r;
};

/** A fresh copy that has been opened the way a person opens it: the stack's on openStack has run. */
async function opened(base: Stack, startCard: number): Promise<Runner> {
  const r = fresh(base, startCard);
  try {
    await r.run("openStack", { type: "stack" });
  } catch {
    /* a problem in openStack is reported once, by the first check below */
  }
  return r;
}

type Add = (i: Issue) => void;

function report(add: Add, e: unknown, label: string, fallback: string): void {
  if (!(e instanceof HyperTalkError)) throw e;
  add({ where: e.objectName || fallback, line: e.line, kind: "runtime", message: `When ${label}: ${e.message}${e.stopped && e.message.includes("too long") ? " (a loop may never end)" : ""}` });
}

export async function dryRun(stack: Stack, all: ScriptOwner[], add: Add, opts: { thorough: boolean; checks: StackCheck[] }): Promise<Coverage> {
  const cov = emptyCoverage();
  const deadline = Date.now() + BUDGET_MS;
  const base = lean(stack);
  const buttons = all.filter((o) => o.visibleButton && o.cardId !== null);
  cov.buttonsTotal = buttons.length;
  let cut = false;
  const outOfTime = (): boolean => {
    if (Date.now() <= deadline) return false;
    cut = true;
    return true;
  };

  // pass 1: on their own
  const first = stack.cards[0]!.id;
  try {
    const r = fresh(base, first);
    await r.run("openStack", { type: "stack" });
    await r.run("openCard", { type: "card", id: first });
  } catch (e) {
    report(add, e, "the stack opens", "the stack");
  }
  for (const [i, c] of stack.cards.entries()) {
    if (outOfTime()) break;
    const label = c.name ? `card "${c.name}"` : `card ${i + 1}`;
    let r: Runner;
    try {
      r = await opened(base, c.id);
      await r.gotoCard(c.id, null);
    } catch (e) {
      report(add, e, `${label} opens`, `card ${i + 1}`);
      continue;
    }
    // games run on idle and arrowKey: give each card about two seconds of idle, then every arrow once
    try {
      if (r.handlesOnCard("idle")) for (let n = 0; n < 20 && r.currentCardId === c.id; n++) await r.run("idle", { type: "card", id: c.id });
    } catch (e) {
      report(add, e, `${label} is left open for a moment (its idle handler)`, `card ${i + 1}`);
    }
    try {
      if (r.handlesOnCard("arrowKey")) for (const k of ["left", "right", "up", "down"]) if (r.currentCardId === c.id) await r.run("arrowKey", { type: "card", id: c.id }, [k]);
    } catch (e) {
      report(add, e, `an arrow key is pressed on ${label}`, `card ${i + 1}`);
    }
  }
  for (const o of buttons) {
    if (outOfTime()) break;
    try {
      const r = await opened(base, o.cardId!);
      await r.gotoCard(o.cardId!, null);
      await r.run("mouseUp", o.ref);
    } catch (e) {
      report(add, e, `${o.label} is clicked`, o.label);
    }
    cov.buttonsRun++;
  }
  if (cov.buttonsRun < cov.buttonsTotal) cov.notes.push(`${cov.buttonsTotal - cov.buttonsRun} of ${cov.buttonsTotal} buttons were not pressed because checking was taking too long.`);

  // passes 2 and 3 only when asked for, and only if the first pass found nothing to fix
  if (opts.thorough && !cut) {
    await sequence(base, stack, buttons, add, cov, outOfTime);
    if (opts.checks.length > 0 && !cut) await runChecks(base, opts.checks, add, cov, outOfTime);
  }
  if (cut && !cov.notes.some((n) => n.includes("too long"))) cov.notes.push("Checking was cut short because it was taking too long.");
  cov.complete = !cut && cov.buttonsRun === cov.buttonsTotal && cov.sequenceRun === cov.sequenceTotal;
  return cov;
}

/** Pass 2: one copy, every button in card order, twice. */
async function sequence(base: Stack, stack: Stack, buttons: ScriptOwner[], add: Add, cov: Coverage, outOfTime: () => boolean): Promise<void> {
  cov.sequenceTotal = buttons.length * 2;
  if (buttons.length === 0) return;
  const r = fresh(base, stack.cards[0]!.id);
  try {
    await r.run("openStack", { type: "stack" });
  } catch (e) {
    report(add, e, "the stack opens", "the stack");
  }
  for (const round of [1, 2]) {
    for (const c of stack.cards) {
      for (const o of buttons) {
        if (o.cardId !== c.id) continue;
        if (outOfTime()) {
          cov.notes.push(`Only ${cov.sequenceRun} of ${cov.sequenceTotal} presses in the in-order pass were made because checking was taking too long.`);
          return;
        }
        try {
          await r.gotoCard(c.id, null); // a person walks to the card, which also runs its openCard handler
          await r.run("mouseUp", o.ref);
        } catch (e) {
          report(add, e, `${o.label} is clicked, ${round === 1 ? "after the buttons before it" : "the second time round"}`, o.label);
        }
        cov.sequenceRun++;
      }
    }
  }
}

// ---------- the checks ----------
const norm = (s: string) => s.trim().toLowerCase();
const quoted = (s: string, re: RegExp): RegExpExecArray | null => re.exec(s.trim());

function cardNamed(r: Runner, name: string): Card | undefined {
  return r.stack.cards.find((c) => norm(c.name) === norm(name));
}
function findOnCard(r: Runner, kind: "button" | "field", name: string): Located | undefined {
  const card = r.currentCard;
  const bg = r.currentBackground;
  const pick = (parts: Part[], layer: "card" | "background", owner: number): Located | undefined => {
    const part = parts.find((p) => p.kind === kind && norm(p.name) === norm(name));
    return part ? { part, layer, owner } : undefined;
  };
  return pick(card.parts, "card", card.id) ?? pick(bg.parts, "background", bg.id);
}

/** Runs one step. Returns a reason when the step names something that is not there, so the check can be set aside. */
async function step(r: Runner, text: string): Promise<string | null> {
  let m: RegExpExecArray | null;
  if ((m = quoted(text, /^press button "(.+?)"(?: on card "(.+?)")?$/i))) {
    if (m[2]) {
      const c = cardNamed(r, m[2]);
      if (!c) return `a check mentions a card called "${m[2]}", which is not in the stack`;
      await r.gotoCard(c.id, null);
    }
    const loc = findOnCard(r, "button", m[1]!);
    if (!loc || !loc.part.visible) return `a check presses a button called "${m[1]}", which is not on that card`;
    await r.run("mouseUp", { type: "part", id: loc.part.id, layer: loc.layer, owner: loc.owner });
    return null;
  }
  if ((m = quoted(text, /^go to card "(.+?)"$/i))) {
    const c = cardNamed(r, m[1]!);
    if (!c) return `a check goes to a card called "${m[1]}", which is not in the stack`;
    await r.gotoCard(c.id, null);
    return null;
  }
  if ((m = quoted(text, /^type "(.*)" into field "(.+?)"$/i))) {
    const loc = findOnCard(r, "field", m[2]!);
    if (!loc) return `a check types into a field called "${m[2]}", which is not on that card`;
    if (loc.layer === "card" || (loc.part.kind === "field" && loc.part.sharedText)) (loc.part as { text: string }).text = m[1]!;
    else r.currentCard.fieldText[String(loc.part.id)] = m[1]!;
    return null;
  }
  return `a check step was not understood: ${text.slice(0, 60)}`;
}

async function runChecks(base: Stack, checks: StackCheck[], add: Add, cov: Coverage, outOfTime: () => boolean): Promise<void> {
  for (const ch of checks) {
    if (outOfTime()) return;
    const r = fresh(base);
    let setAside: string | null = null;
    try {
      await r.run("openStack", { type: "stack" });
      for (const s of ch.do) {
        setAside = await step(r, s);
        if (setAside) break;
      }
    } catch (e) {
      report(add, e, `running the check "${ch.do.join(", ")}"`, "a check");
      continue;
    }
    const loc = setAside ? undefined : findOnCard(r, "field", ch.expect.field);
    if (setAside || !loc) {
      // a check that points at something that is not there says nothing about the stack: say so, and leave it out
      cov.notes.push(setAside ?? `a check looks at a field called "${ch.expect.field}", which is not on the card it ends on`);
      continue;
    }
    cov.checksTotal++;
    const got = r.fieldText(r.currentCard, loc);
    const { equals, contains } = ch.expect;
    const ok = equals !== undefined ? norm(got) === norm(equals) : contains !== undefined ? norm(got).includes(norm(contains)) : true;
    if (ok) cov.checksPassed++;
    else
      add({
        where: "a check",
        kind: "check",
        message: `After ${ch.do.join(", then ")}, the field "${ch.expect.field}" should ${equals !== undefined ? `say "${equals}"` : `contain "${contains}"`}, but it says "${got}".`,
      });
  }
}

// ---------- the words shown to a person ----------
/** One sentence that says what was checked, from the numbers. Never claims more than was done. */
export function coverageLine(c: Coverage | undefined): string {
  if (!c) return "";
  const parts: string[] = [];
  if (c.buttonsTotal === 0) parts.push("There are no buttons to press");
  else if (c.buttonsRun === c.buttonsTotal) parts.push(c.buttonsTotal === 1 ? "The button was pressed on its own" : `All ${c.buttonsTotal} buttons were pressed on their own`);
  else parts.push(`${c.buttonsRun} of ${c.buttonsTotal} buttons were pressed`);
  if (c.sequenceTotal > 0) parts.push(c.sequenceRun === c.sequenceTotal ? "then in order, twice" : `only ${c.sequenceRun} of ${c.sequenceTotal} in-order presses were made`);
  if (c.checksTotal > 0) parts.push(`${c.checksPassed} of ${c.checksTotal} checks passed`);
  return parts.join(", ") + ".";
}
