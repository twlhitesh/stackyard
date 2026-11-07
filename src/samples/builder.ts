// Small helpers for writing sample stacks in code.

import { allocId, makeButton, makeField, makeGraphic, type ButtonStyle, type Card, type FieldStyle, type GraphicShape, type Picture, type Stack } from "../model/types";

export interface CardApi {
  card: Card;
  button(name: string, x: number, y: number, w: number, h: number, script?: string, style?: ButtonStyle, showName?: boolean): CardApi;
  field(name: string, x: number, y: number, w: number, h: number, text?: string, opts?: { style?: FieldStyle; locked?: boolean; size?: number }): CardApi;
  graphic(shape: GraphicShape, x: number, y: number, w: number, h: number, pattern?: number): CardApi;
  picture(p: Picture): CardApi;
}

export function build(name: string, stackScript = "") {
  const stack: Stack = { format: 1, name, script: stackScript, backgrounds: [{ id: 1, name: "", script: "", parts: [] }], cards: [], nextId: 2 };
  const api = (card: Card): CardApi => {
    const self: CardApi = {
      card,
      button(n, x, y, w, h, script = "", style = "roundRect", showName = true) {
        card.parts.push({ ...makeButton(allocId(stack), n, { x, y, w, h }, script), style, showName });
        return self;
      },
      field(n, x, y, w, h, text = "", o = {}) {
        card.parts.push({ ...makeField(allocId(stack), n, { x, y, w, h }, text), style: o.style ?? "rectangle", lockText: o.locked ?? true, textSize: o.size ?? 13 });
        return self;
      },
      graphic(shape, x, y, w, h, pattern = 0) {
        card.parts.push({ ...makeGraphic(allocId(stack), shape, { x, y, w, h }), pattern });
        return self;
      },
      picture(p) {
        card.picture = p;
        return self;
      },
    };
    return self;
  };
  return {
    stack,
    bgField(n: string, x: number, y: number, w: number, h: number, text = "", o: { style?: FieldStyle; locked?: boolean; shared?: boolean; size?: number } = {}) {
      const id = allocId(stack);
      stack.backgrounds[0]!.parts.push({ ...makeField(id, n, { x, y, w, h }, text), style: o.style ?? "rectangle", lockText: o.locked ?? true, sharedText: o.shared ?? false, textSize: o.size ?? 13 });
      return id;
    },
    bgButton(n: string, x: number, y: number, w: number, h: number, script = "") {
      stack.backgrounds[0]!.parts.push(makeButton(allocId(stack), n, { x, y, w, h }, script));
    },
    bgScript(s: string) {
      stack.backgrounds[0]!.script = s;
    },
    card(n: string, script = ""): CardApi {
      const c: Card = { id: allocId(stack), name: n, script, background: 1, parts: [], fieldText: {} };
      stack.cards.push(c);
      return api(c);
    },
    done(): Stack {
      return stack;
    },
  };
}
