// Tools that change a stack: create_stack, add_card, add_part, set_script, apply_changes.
// All edits go through applyChanges (the in-app AI's Change_Set code) and the store's all-or-nothing update.
import { z } from "zod";
import { applyChanges, MAX_OPS, type ChangeEntry, type ChangeResult } from "../../src/ai/changes";
import { AiFormatError, stackFromAi } from "../../src/ai/format";
import { parseScript } from "../../src/interpreter/parser";
import { newStack, type Stack } from "../../src/model/types";
import { SAMPLES } from "../../src/samples";
import { validateStack } from "../../src/validator/validate";
import { ToolFail } from "../errors";
import { ok, plural } from "../reply";
import { Name, ObjectInput, PartInput, cardArg, scriptText, stackArg, type ObjectInputT } from "../schemas";
import { defineTool, type ToolContext } from "./define";

const asFail = (e: unknown): unknown => (e instanceof AiFormatError ? new ToolFail(e.message) : e);

/** Every script a call adds or changes must parse, so a stored stack never has a script the Interpreter can't read. */
export function assertScriptsParse(entries: ChangeEntry[]): void {
  for (const e of entries) {
    if (!e.newScript || e.newScript === e.oldScript || !e.newScript.trim()) continue;
    const r = parseScript(e.newScript);
    if (!r.ok) {
      const first = r.errors[0]!;
      throw new ToolFail(`The script for ${e.what} has a mistake. ${first.message} Nothing was saved.`);
    }
  }
}

function runChanges(draft: Stack, ops: unknown[], summary?: string): ChangeResult {
  let result: ChangeResult;
  try {
    result = applyChanges(draft, { ops, summary });
  } catch (e) {
    throw asFail(e);
  }
  assertScriptsParse(result.entries);
  return result;
}

/** Apply operations to a stored stack, all or nothing. */
async function edit(ctx: ToolContext, stack: string, ops: unknown[], summary?: string): Promise<{ result: ChangeResult; stackName: string }> {
  let result!: ChangeResult;
  const saved = await ctx.store.update(stack, (draft) => {
    result = runChanges(draft, ops, summary);
    return result.stack;
  });
  return { result, stackName: saved.stackName };
}

const compact = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

function buildContent(name: string, content: Record<string, unknown>): Stack {
  let stack: Stack;
  try {
    stack = stackFromAi(content);
  } catch (e) {
    throw asFail(e);
  }
  stack.name = name;
  return stack;
}

async function checkSyntax(stack: Stack): Promise<void> {
  const { issues } = await validateStack(stack, { dryRun: false });
  const bad = issues.find((i) => i.kind === "syntax");
  if (bad) throw new ToolFail(`The script for ${bad.where} has a mistake. ${bad.message} Nothing was saved.`);
}

const objectTarget = (o: ObjectInputT): Record<string, unknown> =>
  o.kind === "stack" ? { stack: true } : o.kind === "background" ? { background: true } : o.kind === "card" ? { card: o.card } : { card: o.card, part: o.part };

export function registerEditTools(ctx: ToolContext): void {
  const sampleKeys = SAMPLES.map((s) => s.key) as [string, ...string[]];

  defineTool(ctx, "create_stack", {
    title: "Create a stack",
    description: "Make a new stack and save it. Give only a name for a blank one, or `from_sample` to copy a sample, or `content` (the AI format: name, optional script, optional background, cards with parts) to build a whole stack at once. Won't overwrite an existing stack. Every script must parse.",
    input: z.object({
      name: Name.describe("The stack's name. It also becomes the file name."),
      from_sample: z.enum(sampleKeys).optional().describe("Copy a sample stack."),
      content: z.record(z.string(), z.unknown()).optional().describe("A whole stack: { cards: [{ name, script, parts: [{ type, name, x, y, w, h, script, text }] }], background?, script? }."),
    }).strict(),
    readOnly: false,
  }, async ({ name, from_sample, content }) => {
    if (from_sample && content) throw new ToolFail("Use either from_sample or content, not both.");
    const created = await ctx.store.create(name, (title) => {
      if (content) return buildContent(title, content);
      const stack = from_sample ? SAMPLES.find((s) => s.key === from_sample)!.build() : newStack(title);
      stack.name = title;
      return stack;
    }, content ? checkSyntax : undefined);
    return ok(`Created the stack "${created.stackName}" with ${plural(created.stack.cards.length, "card")}.`, { stack: created.stackName, cards: created.stack.cards.length, path: created.file });
  });

  defineTool(ctx, "add_card", {
    title: "Add a card",
    description: "Add a card to a stack, optionally with a script and parts (buttons, fields, shapes). It goes at the end, or after the card named in `after`. Scripts must parse. Changes nothing else.",
    input: z.object({
      stack: stackArg,
      name: z.string().max(100).optional().describe("The new card's name."),
      after: cardArg.optional().describe("Put the new card after this card."),
      script: scriptText.optional().describe("The card's HyperTalk script."),
      parts: z.array(PartInput).max(25).optional().describe("Parts to put on the card (at most 25)."),
    }).strict(),
    readOnly: false,
  }, async ({ stack, name, after, script, parts }) => {
    const op = compact({ op: "addCard", card: compact({ name, script, parts }), after });
    const { result, stackName } = await edit(ctx, stack, [op]);
    const index = result.stack.cards.findIndex((c) => c.id === result.entries[0]!.cardId);
    return ok(`Added ${result.entries[0]!.what} to "${stackName}" as card ${index + 1} of ${result.stack.cards.length}.`, { card: result.stack.cards[index]!.name, position: index + 1 });
  });

  defineTool(ctx, "add_part", {
    title: "Add a part",
    description: "Add one button, field or shape to a card, or to the background when `card` is `background`. Positions are kept inside the 512x342 card. Scripts must parse.",
    input: z.object({
      stack: stackArg,
      card: cardArg.describe("A card name, `card N`, or `background`."),
      part: PartInput.describe("The part to add."),
    }).strict(),
    readOnly: false,
  }, async ({ stack, card, part }) => {
    const { result, stackName } = await edit(ctx, stack, [{ op: "addPart", card, part }]);
    const entry = result.entries[0]!;
    return ok(`Added ${entry.what} in "${stackName}".`, { id: entry.partId, kind: part.type, name: part.name ?? "" });
  });

  defineTool(ctx, "set_script", {
    title: "Set a script",
    description: "Replace the script of the stack, the background, a card or a part (`object`). The script must parse; an empty script removes it. It is stored exactly as given.",
    input: z.object({
      stack: stackArg,
      object: ObjectInput.describe("Which object: {kind:'stack'}, {kind:'background'}, {kind:'card', card}, or {kind:'part', card, part}."),
      script: scriptText.describe("The new HyperTalk script. Empty text removes the script."),
    }).strict(),
    readOnly: false,
    destructive: true,
  }, async ({ stack, object, script }) => {
    const { result } = await edit(ctx, stack, [{ op: "updateScript", target: objectTarget(object), script }]);
    const lines = script.trim() ? script.split("\n").length : 0;
    return ok(`Set the script of ${result.entries[0]!.what} (${plural(lines, "line")}).`);
  });

  defineTool(ctx, "apply_changes", {
    title: "Apply a batch of changes",
    description: `Apply up to ${MAX_OPS} edits all-or-nothing. Each op has "op": addCard {card,after?}, removeCard {card}, addPart {card,part}, removePart {card,part}, updatePart {card,part,set}, updateScript {target,script}, setText {card,part,text}. Cards and parts are named; "background" works as a card. Can remove things.`,
    input: z.object({
      stack: stackArg,
      ops: z.array(z.record(z.string(), z.unknown())).min(1).max(MAX_OPS).describe(`The operations, in order (1 to ${MAX_OPS}).`),
      summary: z.string().max(300).optional().describe("One sentence about what this batch does."),
    }).strict(),
    readOnly: false,
    destructive: true,
  }, async ({ stack, ops, summary }) => {
    const { result, stackName } = await edit(ctx, stack, ops, summary);
    const lines = result.entries.map((e) => `${e.kind} ${e.what}`);
    return ok(`Applied ${plural(ops.length, "operation")} to "${stackName}".${result.summary ? ` ${result.summary}` : ""}`, lines.join("\n"));
  });
}
