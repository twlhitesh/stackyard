// Tools that try a stack on a throwaway copy: send_message, press_button, run_script. They never write.
import { z } from "zod";
import { ToolFail } from "../errors";
import { describeRun, playCopy } from "../play";
import { findCard, findPartOnCard, resolveTarget } from "../resolve";
import { ok } from "../reply";
import { ObjectInput, cardArg, stackArg } from "../schemas";
import { defineTool, type ToolContext } from "./define";

const MESSAGE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,59}$/;
const NO_HANDLER = "Nothing handled it: no handler for that message exists on the object, its card, its background or the stack.";

export function registerRunTools(ctx: ToolContext): void {
  defineTool(ctx, "send_message", {
    title: "Send a message",
    description: "Send a message such as `openCard` or `mouseUp` to an object on a throwaway copy of the stack and report what happened: errors, dialogs, sounds, the end card and fields that changed. The stored stack is never changed.",
    input: z.object({
      stack: stackArg,
      message: z.string().describe("The message name: letters, digits and underscores, starting with a letter (60 at most)."),
      to: ObjectInput.optional().describe("The object that gets the message. Default: the start card."),
      args: z.array(z.string().max(1000)).max(10).optional().describe("Message arguments (at most 10)."),
      start_card: cardArg.optional().describe("The card to start on. Default: the first card."),
    }).strict(),
    readOnly: true,
  }, async ({ stack: name, message, to, args, start_card }) => {
    if (!MESSAGE_NAME.test(message)) throw new ToolFail("A message name must start with a letter and use only letters, digits and underscores (60 at most).");
    const { stack } = await ctx.store.load(name);
    const target = resolveTarget(stack, to, start_card);
    const report = await playCopy(stack, target.startCardId, async (runner) => ({ handled: await runner.run(message, target.ref, args ?? []) }));
    const noHandler = report.ok && !report.handled ? ` ${NO_HANDLER}` : "";
    return ok(describeRun(report, `The message ${message}`) + noHandler, report);
  });

  defineTool(ctx, "press_button", {
    title: "Press a button",
    description: "Click a button the way a person would (sends mouseUp) on a throwaway copy, and report what happened. The button may be on the card or on its background. Refuses hidden or turned-off buttons. The stored stack is never changed.",
    input: z.object({
      stack: stackArg,
      button: z.string().min(1).max(100).describe("The button's name, or `part N`."),
      card: cardArg.optional().describe("The card the button is on. Default: the first card."),
    }).strict(),
    readOnly: true,
  }, async ({ stack: name, button, card }) => {
    const { stack } = await ctx.store.load(name);
    const found = findPartOnCard(stack, card ? findCard(stack, card).card : stack.cards[0]!, button);
    const p = found.part;
    if (p.kind !== "button") throw new ToolFail(`"${button}" is a ${p.kind === "graphic" ? "shape" : p.kind}, not a button.`);
    if (!p.visible) throw new ToolFail(`Button "${button}" is hidden, so a person couldn't click it.`);
    if (!p.enabled) throw new ToolFail(`Button "${button}" is turned off, so a click on it would do nothing.`);
    const startCard = card ? findCard(stack, card).card : stack.cards[0]!;
    const report = await playCopy(stack, startCard.id, async (runner) => ({ handled: await runner.run("mouseUp", { type: "part", id: p.id, layer: found.layer, owner: found.owner }) }));
    const noHandler = report.ok && !report.handled ? ` Nothing handled mouseUp: the button, its card, its background and the stack have no "on mouseUp".` : "";
    return ok(describeRun(report, `Pressing "${button}"`) + noHandler, report);
  });

  defineTool(ctx, "run_script", {
    title: "Run a line of HyperTalk",
    description: "Run lines of HyperTalk as if typed into the Message_Box, on a throwaway copy of the stack. A bare expression such as `2 + 2` shows its value. Reports errors, dialogs, sounds and changed fields. The stored stack is never changed.",
    input: z.object({
      stack: stackArg,
      script: z.string().min(1).max(2000).describe("HyperTalk statements, one per line (2,000 characters at most)."),
      start_card: cardArg.optional().describe("The card to run on. Default: the first card."),
    }).strict(),
    readOnly: true,
  }, async ({ stack: name, script, start_card }) => {
    const { stack } = await ctx.store.load(name);
    const target = resolveTarget(stack, undefined, start_card);
    const report = await playCopy(stack, target.startCardId, async (runner) => {
      const r = await runner.runMessageBox(script);
      return r.ok ? { handled: true } : { error: r.error };
    });
    return ok(describeRun(report, "That script"), report);
  });
}
