// Tool input shapes, and plain-English wording for input mistakes (no JavaScript words).
import { z } from "zod";
import { MAX_SCRIPT_CHARS } from "../src/interpreter/parser";

const KINDS: Record<string, string> = { string: "text", number: "a number", int: "a whole number", boolean: "true or false", object: "an object", array: "a list" };

function fieldOf(path: PropertyKey[]): string {
  return path.length ? `\`${path.map(String).join(".")}\`` : "the input";
}

function sizeWord(origin: string): string {
  return origin === "string" ? " characters" : origin === "array" || origin === "set" ? " items" : "";
}

/** One sentence per input mistake, naming the field and what is expected. */
export function plainIssue(iss: { code: string; path?: PropertyKey[]; input?: unknown; expected?: string; values?: unknown[]; keys?: string[]; origin?: string; minimum?: unknown; maximum?: unknown; inclusive?: boolean }): string {
  const f = fieldOf(iss.path ?? []);
  switch (iss.code) {
    case "invalid_type":
      return iss.input === undefined ? `${f} is required` : `${f} must be ${KINDS[iss.expected ?? ""] ?? "a different kind of value"}`;
    case "invalid_value":
      return `${f} must be one of: ${(iss.values ?? []).map(String).join(", ")}`;
    case "unrecognized_keys":
      return `these settings are not known: ${(iss.keys ?? []).join(", ")}`;
    case "too_small":
      return `${f} is too short or too small (the least allowed is ${String(iss.minimum)}${sizeWord(iss.origin ?? "")})`;
    case "too_big":
      return `${f} is too long or too big (the limit is ${String(iss.maximum)}${sizeWord(iss.origin ?? "")})`;
    case "invalid_union":
      return `${f} doesn't match any of the allowed forms`;
    default:
      return `${f} is not valid`;
  }
}

z.config({ customError: (iss) => plainIssue(iss as Parameters<typeof plainIssue>[0]) });

export const Name = z.string().trim().min(1).max(100);
export const stackArg = Name.describe("The stack's name, as shown by list_stacks.");
export const cardArg = Name.describe("A card name, or `card 2` (counting from 1). Letter case doesn't matter.");
export const scriptText = z.string().max(MAX_SCRIPT_CHARS);

const optInt = (min: number, max: number, text: string) => z.number().int().min(min).max(max).optional().describe(text);

export const PartInput = z
  .object({
    type: z.enum(["button", "field", "shape"]).describe("What kind of part."),
    name: z.string().max(100).optional().describe("The part's name."),
    x: optInt(0, 512, "Left edge in pixels (the card is 512 wide)."),
    y: optInt(0, 342, "Top edge in pixels (the card is 342 high)."),
    w: optInt(8, 512, "Width in pixels."),
    h: optInt(8, 342, "Height in pixels."),
    script: scriptText.optional().describe("HyperTalk script (buttons and fields)."),
    text: z.string().max(20000).optional().describe("Starting text (fields)."),
    style: z.string().max(20).optional().describe("Button: transparent, opaque, rectangle, roundRect, shadow, checkBox, radioButton. Field: transparent, opaque, rectangle, shadow, scrolling."),
    shape: z.enum(["line", "rect", "roundRect", "oval"]).optional().describe("Shape kind (shapes)."),
    size: optInt(6, 48, "Text size."),
    locked: z.boolean().optional().describe("Fields: true means the reader can't type in it."),
    shared: z.boolean().optional().describe("Background fields: true shows the same text on every card."),
    visible: z.boolean().optional().describe("False hides the part."),
    showName: z.boolean().optional().describe("Buttons: show the name on the button."),
    family: optInt(0, 15, "Buttons: radio-button family number."),
  })
  .strict();

export const ObjectInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("stack") }).strict(),
  z.object({ kind: z.literal("background") }).strict(),
  z.object({ kind: z.literal("card"), card: cardArg }).strict(),
  z.object({ kind: z.literal("part"), card: cardArg.describe("A card name, `card N`, or `background`."), part: Name.describe("A part name, or `part N`.") }).strict(),
]);

export type PartInputT = z.infer<typeof PartInput>;
export type ObjectInputT = z.infer<typeof ObjectInput>;
