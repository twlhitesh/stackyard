// Headless runs on a throwaway copy, and field readings. Nothing here can write a stack to disk.
import { HeadlessHost } from "../src/interpreter/host";
import { Runner } from "../src/interpreter/runner";
import { HyperTalkError } from "../src/interpreter/values";
import type { Stack } from "../src/model/types";
import { cardLabel } from "./resolve";

const MAX_RECORDS = 50;
const MAX_READINGS = 200;
const MAX_TEXT = 2000;

export interface FieldReading {
  card: string;
  field: string;
  layer: "card" | "background";
  text: string;
  shortened?: boolean;
}

export interface RunReport {
  ok: boolean;
  handled: boolean;
  error?: { message: string; where: string; handler: string; line: number; ranTooLong: boolean };
  startCard: string;
  endCard: string;
  dialogs: { kind: string; text: string; reply: string }[];
  sounds: string[];
  beeps: number;
  effects: string[];
  messageBox: string[];
  fields: FieldReading[];
  changed: FieldReading[];
  truncated?: string[];
}

/** HeadlessHost already records sounds, beeps and Message_Box lines; this adds dialog text. */
export class RecordingHost extends HeadlessHost {
  dialogs: { kind: string; text: string; reply: string }[] = [];
  override async answer(text: string, buttons: string[]): Promise<string> {
    const reply = await super.answer(text, buttons);
    this.dialogs.push({ kind: "answer", text, reply });
    return reply;
  }
  override async ask(question: string, dflt: string): Promise<string | null> {
    const reply = await super.ask(question, dflt);
    this.dialogs.push({ kind: "ask", text: question, reply: reply ?? "" });
    return reply;
  }
}

interface RawReading extends FieldReading {
  key: string;
}

/** Every field's text on the given cards (all cards when none given), by the Runner's own rule. */
function rawReadings(stack: Stack, cardIds?: number[]): RawReading[] {
  const runner = new Runner(stack, new HeadlessHost());
  const out: RawReading[] = [];
  stack.cards.forEach((card, i) => {
    if (cardIds && !cardIds.includes(card.id)) return;
    const bg = stack.backgrounds.find((b) => b.id === card.background) ?? stack.backgrounds[0]!;
    const layers = [{ layer: "card" as const, owner: card.id, parts: card.parts }, { layer: "background" as const, owner: bg.id, parts: bg.parts }];
    for (const { layer, owner, parts } of layers) {
      for (const part of parts) {
        if (part.kind !== "field") continue;
        const text = runner.fieldText(card, { part, layer, owner });
        out.push({ key: `${card.id}:${layer}:${part.id}`, card: cardLabel(card, i), field: part.name || `id ${part.id}`, layer, text });
      }
    }
  });
  return out;
}

const trimReading = ({ key: _key, ...r }: RawReading): FieldReading => (r.text.length > MAX_TEXT ? { ...r, text: r.text.slice(0, MAX_TEXT), shortened: true } : r);

export function readFields(stack: Stack, cardId?: number): { fields: FieldReading[]; more: number } {
  const all = rawReadings(stack, cardId === undefined ? undefined : [cardId]);
  return { fields: all.slice(0, MAX_READINGS).map(trimReading), more: Math.max(0, all.length - MAX_READINGS) };
}

const capped = <T>(list: T[], name: string, truncated: string[]): T[] => {
  if (list.length > MAX_RECORDS) truncated.push(name);
  return list.slice(0, MAX_RECORDS);
};

export interface PlayOutcome {
  handled?: boolean;
  /** An error that has no object or line, such as a Message_Box mistake. */
  error?: string;
}

/** Run something on a clone of the stack and report what happened. The stored stack is never passed to a Runner. */
export async function playCopy(stored: Stack, startCardId: number, body: (runner: Runner) => Promise<PlayOutcome>): Promise<RunReport> {
  const play = structuredClone(stored);
  const before = new Map(rawReadings(play).map((r) => [r.key, r.text]));
  const host = new RecordingHost();
  const runner = new Runner(play, host, startCardId);
  runner.statementLimit = 100_000;
  const index = (id: number) => play.cards.findIndex((c) => c.id === id);
  const startCard = cardLabel(play.cards[index(startCardId)] ?? play.cards[0]!, Math.max(0, index(startCardId)));
  let outcome: PlayOutcome = {};
  let error: RunReport["error"];
  try {
    outcome = await body(runner);
    if (outcome.error) error = { message: outcome.error, where: "", handler: "", line: 0, ranTooLong: /too long/i.test(outcome.error) };
  } catch (e) {
    if (!(e instanceof HyperTalkError)) throw e;
    error = { message: e.message, where: e.objectName, handler: e.handlerName, line: e.line, ranTooLong: e.stopped };
  }
  const end = runner.currentCard;
  const truncated: string[] = [];
  const after = rawReadings(play);
  const report: RunReport = {
    ok: !error,
    handled: outcome.handled ?? false,
    ...(error ? { error } : {}),
    startCard,
    endCard: cardLabel(end, Math.max(0, index(end.id))),
    dialogs: capped(host.dialogs, "dialogs", truncated),
    sounds: capped(host.sounds, "sounds", truncated),
    beeps: host.beeps,
    effects: capped(host.effects, "effects", truncated),
    messageBox: capped(host.messages, "messageBox", truncated),
    fields: rawReadings(play, [end.id]).map(trimReading),
    changed: after.filter((r) => before.get(r.key) !== r.text).slice(0, MAX_READINGS).map(trimReading),
  };
  if (truncated.length) report.truncated = truncated;
  return report;
}

/** The one sentence that opens a run result. */
export function describeRun(r: RunReport, what: string): string {
  if (r.error) return `${what} stopped with a problem: ${r.error.message}${r.error.where ? ` (in ${r.error.where}${r.error.line ? `, line ${r.error.line}` : ""})` : ""}`;
  const bits = [r.dialogs.length ? `${r.dialogs.length} dialog(s)` : "", r.sounds.length ? `${r.sounds.length} sound(s)` : "", r.changed.length ? `${r.changed.length} field(s) changed` : ""].filter(Boolean);
  return `${what} ran without a problem${bits.length ? ` (${bits.join(", ")})` : ""}. It ended on card "${r.endCard}".`;
}
