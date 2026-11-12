// Stack data model. Plain JSON-friendly objects; no classes.

export const FORMAT_VERSION = 1;
export const CARD_W = 512;
export const CARD_H = 342;
/** New pictures are stored this many times finer than the card (1024 x 684), so they stay sharp on big and high-density screens. Older 512 x 342 pictures still load. */
export const PICTURE_SCALE = 2;
/** The largest picture a stack may hold, in picture pixels. */
export const PICTURE_MAX_SCALE = 3;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 1-bit picture. `data` is base64 of rows packed 8 pixels per byte, 1 = black. */
export interface Picture {
  width: number;
  height: number;
  data: string;
  description: string;
}

export type ButtonStyle = "transparent" | "opaque" | "rectangle" | "roundRect" | "shadow" | "checkBox" | "radioButton";
export type FieldStyle = "transparent" | "opaque" | "rectangle" | "shadow" | "scrolling";
export type GraphicShape = "line" | "rect" | "roundRect" | "oval";

interface PartBase {
  id: number;
  name: string;
  script: string;
  rect: Rect;
  visible: boolean;
  textFont: string;
  textSize: number;
  textStyle: string;
}

export interface Button extends PartBase {
  kind: "button";
  style: ButtonStyle;
  enabled: boolean;
  autoHilite: boolean;
  hilite: boolean;
  family: number;
  showName: boolean;
  icon: string;
}

export interface Field extends PartBase {
  kind: "field";
  style: FieldStyle;
  lockText: boolean;
  sharedText: boolean;
  /** Text of a card field, or of a shared background field. */
  text: string;
}

export interface Graphic extends PartBase {
  kind: "graphic";
  shape: GraphicShape;
  pattern: number;
}

export type Part = Button | Field | Graphic;

export interface Background {
  id: number;
  name: string;
  script: string;
  picture?: Picture;
  parts: Part[];
}

export interface Card {
  id: number;
  name: string;
  script: string;
  picture?: Picture;
  background: number;
  parts: Part[];
  /** Text of non-shared background fields on this card, keyed by part id. */
  fieldText: Record<string, string>;
}

export interface Stack {
  format: number;
  name: string;
  script: string;
  backgrounds: Background[];
  cards: Card[];
  /** Next unused object id. Ids are never reused. */
  nextId: number;
}

export type ObjectRef =
  | { type: "stack" }
  | { type: "background"; id: number }
  | { type: "card"; id: number }
  | { type: "part"; id: number; layer: "card" | "background"; owner: number };

export function newStack(name: string): Stack {
  return {
    format: FORMAT_VERSION,
    name,
    script: "",
    backgrounds: [{ id: 1, name: "", script: "", parts: [] }],
    cards: [{ id: 2, name: "", script: "", background: 1, parts: [], fieldText: {} }],
    nextId: 3,
  };
}

export function allocId(stack: Stack): number {
  return stack.nextId++;
}

export function makeButton(id: number, name: string, rect: Rect, script = ""): Button {
  return { kind: "button", id, name, script, rect, visible: true, textFont: "pixel", textSize: 12, textStyle: "plain", style: "roundRect", enabled: true, autoHilite: true, hilite: false, family: 0, showName: true, icon: "" };
}

export function makeField(id: number, name: string, rect: Rect, text = ""): Field {
  return { kind: "field", id, name, script: "", rect, visible: true, textFont: "pixel", textSize: 12, textStyle: "plain", style: "rectangle", lockText: true, sharedText: false, text };
}

export function makeGraphic(id: number, shape: GraphicShape, rect: Rect): Graphic {
  return { kind: "graphic", id, name: "", script: "", rect, visible: true, textFont: "pixel", textSize: 12, textStyle: "plain", shape, pattern: 0 };
}
