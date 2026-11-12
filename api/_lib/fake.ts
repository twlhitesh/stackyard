// A fake AI model for automated browser tests. It answers instantly and the same way every time.
//
// SAFETY: this file is never used unless fakeAiAllowed() says yes, and that needs an explicit
// STACKYARD_FAKE_AI=1 in a non-production, non-Vercel environment. The client bundle never imports
// anything from api/, so this file and its marker string cannot reach the browser (tests/fakeAi.test.ts).

import type { AIProvider, ChatMessage, ProviderResult } from "./provider.js";

/** A string that only appears in this file. Tests search built output for it. */
export const FAKE_PROVIDER_MARKER = "stackyard-fake-provider-7f3a91";
export const FAKE_AI_VARIABLE = "STACKYARD_FAKE_AI";

type Env = Record<string, string | undefined>;

/** True only when a person explicitly turned the fake on, outside production and outside Vercel. */
export function fakeAiAllowed(env: Env): boolean {
  if (env[FAKE_AI_VARIABLE] !== "1") return false;
  if ((env.NODE_ENV ?? "").toLowerCase() === "production") return false;
  if (env.VERCEL !== undefined || env.VERCEL_ENV !== undefined) return false;
  return true;
}

const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f"\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

const go = (comment: string, card: string, extra = "") => `on mouseUp\n  -- ${comment}\n${extra}  go to card "${card}"\nend mouseUp`;

const title = (text: string) => ({ type: "field", name: "Title", x: 20, y: 16, w: 472, h: 40, text, style: "transparent", size: 28 });

function createAnswer(request: string) {
  return {
    name: "Fake Quiz",
    cards: [
      {
        name: "Start",
        parts: [
          title("Fake Quiz"),
          { type: "field", name: "Idea", x: 20, y: 80, w: 472, h: 70, text: `You asked for: ${clean(request, 80)}`, style: "transparent", size: 16 },
          { type: "button", name: "Begin", x: 176, y: 180, w: 160, h: 40, script: go("go to the question", "Question") },
        ],
      },
      {
        name: "Question",
        parts: [
          title("A question"),
          { type: "field", name: "Ask", x: 20, y: 80, w: 472, h: 50, text: "What is 2 + 2?", style: "transparent", size: 20 },
          { type: "button", name: "Show answer", x: 176, y: 160, w: 160, h: 40, script: 'on mouseUp\n  -- tell the answer\n  answer "It is 4."\nend mouseUp' },
          { type: "button", name: "Back", x: 20, y: 290, w: 100, h: 32, script: go("go back to the first card", "Start") },
        ],
      },
    ],
  };
}

interface AiStack {
  cards?: { name?: string; parts?: { name?: string }[] }[];
}

function changeAnswer(stackJson: string) {
  let cards: NonNullable<AiStack["cards"]> = [];
  try {
    cards = (JSON.parse(stackJson) as AiStack).cards ?? [];
  } catch {
    /* no cards known: only add a card below */
  }
  const names = new Set(cards.map((c) => (c.name ?? "").toLowerCase()));
  let name = "Thank you";
  for (let n = 2; names.has(name.toLowerCase()); n++) name = `Thank you ${n}`;
  const home = cards[0]?.name || "Start";
  const ops: unknown[] = [];
  const start = cards.find((c) => c.name === "Start");
  if (start?.parts?.some((p) => p.name === "Begin")) {
    ops.push({ op: "updatePart", card: "Start", part: "Begin", set: { script: go("play a chime, then go to the question", "Question", '  play "chime"\n') } });
  }
  ops.push({
    op: "addCard",
    card: {
      name,
      parts: [
        title("Thank you"),
        { type: "button", name: "Home", x: 176, y: 160, w: 160, h: 40, script: go("go back to the first card", home) },
      ],
    },
  });
  return { summary: `Added a "${name}" card and made the Begin button play a chime.`, ops };
}

/** Answers "create" and "change" with fixed, valid results. The two answers always differ. */
export class FakeProvider implements AIProvider {
  readonly marker = FAKE_PROVIDER_MARKER;

  async generate({ messages }: { system: string; messages: ChatMessage[]; model: string; signal: AbortSignal }): Promise<ProviderResult> {
    const first = messages[0]?.text ?? "";
    const text = (o: unknown): ProviderResult => ({ kind: "text", text: JSON.stringify(o) });
    if (first.startsWith("Mode: create\n")) return text(createAnswer(first.slice(first.indexOf("request:\n") + "request:\n".length)));
    if (first.startsWith("Mode: change\n")) {
      const a = first.indexOf("The current stack:\n") + "The current stack:\n".length;
      const b = first.indexOf("\n\nThe author's request:\n");
      return text(changeAnswer(first.slice(a, b > a ? b : undefined)));
    }
    return { kind: "unavailable" };
  }
}

/** A fake picture for browser tests: a fixed starry scene, with every spot boxed in a row along the bottom. */
export async function fakeDraw(prompt: string, spots: { part: number; what: string }[]): Promise<import("./art.js").DrawResult> {
  const { Bitmap, stars } = await import("../../src/samples/bitmap.js");
  const b = stars(new Bitmap(), 120, prompt.length, 200);
  b.disc(400, 70, 36).disc(388, 62, 36, 4, 0).rect(0, 260, 512, 82, 2);
  const boxes = spots.map((s, i) => ({ part: s.part, rect: { x: 20 + i * 90, y: 270, w: 80, h: 60 } }));
  return { kind: "ok", drawn: { picture: b.toPicture(`${FAKE_PROVIDER_MARKER}: ${prompt.slice(0, 200)}`), boxes }, looked: spots.length > 0 };
}
