// Pictures for AI-built stacks. The writer model describes each card's picture and names the objects that
// should be clickable ("spots"). Here an image model (FLUX.2 on Azure) draws it, Stackyard turns it into a
// 1-bit card picture with Atkinson dithering, and a vision model says where each spot is, so the invisible
// buttons sit on the kettle, the cat or the door. Nothing here runs model-written code.

import { createHash } from "node:crypto";
import { atkinsonDither, packBits } from "../../src/app/dither.js";
import { CARD_H, CARD_W, PICTURE_SCALE, type Picture, type Rect } from "../../src/model/types.js";
import type { ArtConfig } from "./config.js";
import { coverResize, decodePngGray, stretch } from "./png.js";

export interface Spot {
  part: number;
  what: string;
}

export interface Drawn {
  picture: Picture;
  boxes: { part: number; rect: Rect }[];
}

export type DrawResult = { kind: "ok"; drawn: Drawn; looked: boolean } | { kind: "blocked" } | { kind: "quota" } | { kind: "busy" } | { kind: "unavailable" };

/** Every picture gets the same art direction, so stacks look like 1980s engravings and dither cleanly. */
export const ART_STYLE =
  "Black ink illustration on plain white paper, in the style of a 19th-century book engraving or woodcut: bold black outlines, crosshatching for shadows, high contrast, lots of white space, no gray wash. Absolutely no writing anywhere: no text, no letters, no numbers, no labels on jars, cups or bottles, no signs, no signature, no border, no frame. Wide landscape scene.";

export const artKey = (prompt: string, spots: Spot[]) => createHash("sha256").update(prompt + "\n" + spots.map((s) => s.what.toLowerCase()).join("|")).digest("hex").slice(0, 40);

async function postJson(f: typeof fetch, url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal): Promise<{ status: number; json: any }> {
  const r = await f(url, { method: "POST", signal, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  let json: any = null;
  try {
    json = await r.json();
  } catch {
    /* no body */
  }
  return { status: r.status, json };
}

/** 1-bit picture from a PNG, at PICTURE_SCALE times the card size (the illustrator draws 1024 wide, so none of its detail is thrown away). */
export function pictureFromPng(png: Uint8Array, description: string): Picture {
  const w = CARD_W * PICTURE_SCALE, h = CARD_H * PICTURE_SCALE;
  const gray = stretch(coverResize(decodePngGray(png), w, h));
  const bits = atkinsonDither(gray, w, h);
  return { width: w, height: h, data: packBits(bits, w, h), description: description.slice(0, 500) };
}

/** Ask the vision model where each spot is. Boxes that are missing or nonsense are left out. */
async function findSpots(c: ArtConfig, f: typeof fetch, pngB64: string, spots: Spot[], signal: AbortSignal): Promise<{ part: number; rect: Rect }[]> {
  if (!spots.length) return [];
  const list = spots.map((s) => `${s.part}: ${s.what}`).join("\n");
  const { status, json } = await postJson(f, c.eyeUrl, { "api-key": c.key }, {
    model: c.eyeDeployment,
    messages: [{
      role: "user",
      content: [
        { type: "text", text: `For each numbered object below, give the box around it on a grid where the picture is 1000 wide and 1000 high (0,0 is the top-left corner): left x, top y, width w, height h. If an object is not in the picture, leave it out.\n${list}\nAnswer with JSON only: {"spots":[{"id":number,"x":number,"y":number,"w":number,"h":number}]}` },
        { type: "image_url", image_url: { url: `data:image/png;base64,${pngB64}`, detail: "low" } },
      ],
    }],
    response_format: { type: "json_object" },
    max_tokens: 600,
    temperature: 0,
  }, signal);
  if (status !== 200) return [];
  let parsed: any;
  try {
    parsed = JSON.parse(json?.choices?.[0]?.message?.content ?? "");
  } catch {
    return [];
  }
  const wanted = new Set(spots.map((s) => s.part));
  const out: { part: number; rect: Rect }[] = [];
  for (const b of Array.isArray(parsed?.spots) ? parsed.spots : []) {
    const id = Number(b?.id);
    // from the 1000 grid to card pixels, padded by a tenth on each side: tests put boxes within about 20 pixels
    const fx = CARD_W / 1000, fy = CARD_H / 1000;
    const pw = Number(b?.w) * fx * 0.1, ph = Number(b?.h) * fy * 0.1;
    const x = Number(b?.x) * fx - pw, y = Number(b?.y) * fy - ph, w = Number(b?.w) * fx + 2 * pw, h = Number(b?.h) * fy + 2 * ph;
    if (!wanted.has(id) || ![x, y, w, h].every(Number.isFinite) || w < 6 || h < 6) continue;
    const rw = Math.round(Math.min(CARD_W, Math.max(24, w)));
    const rh = Math.round(Math.min(CARD_H, Math.max(24, h)));
    out.push({ part: id, rect: { x: Math.round(Math.max(0, Math.min(CARD_W - rw, x))), y: Math.round(Math.max(0, Math.min(CARD_H - rh, y))), w: rw, h: rh } });
    wanted.delete(id);
  }
  return out;
}

/** Draw one card picture and find its spots. */
export async function drawCard(c: ArtConfig, prompt: string, spots: Spot[], signal: AbortSignal, f: typeof fetch = fetch): Promise<DrawResult> {
  let res: { status: number; json: any };
  try {
    res = await postJson(f, `${c.endpoint}/providers/blackforestlabs/v1/flux-2-pro?api-version=preview`, { Authorization: `Bearer ${c.key}` }, {
      model: c.artDeployment,
      prompt: `${ART_STYLE} Scene: ${prompt}`,
      // 1024 x 688 is about 0.7 megapixels (one price unit) and has the card's shape; both sides are multiples of 16
      width: 1024,
      height: 688,
      output_format: "png",
      num_images: 1,
    }, signal);
  } catch {
    return { kind: "unavailable" };
  }
  // 429 is the deployment's requests-per-minute limit, not money: the page waits and asks again
  if (res.status === 429) return { kind: "busy" };
  const code = String(res.json?.error?.code ?? "").toLowerCase();
  if (code.includes("content") || code.includes("moderat") || code.includes("safety")) return { kind: "blocked" };
  if (res.status === 402 || res.status === 403) return { kind: "quota" };
  const b64: unknown = res.json?.data?.[0]?.b64_json;
  if (res.status !== 200 || typeof b64 !== "string") return { kind: "unavailable" };
  let picture: Picture;
  try {
    picture = pictureFromPng(Buffer.from(b64, "base64"), prompt);
  } catch {
    return { kind: "unavailable" };
  }
  let boxes: { part: number; rect: Rect }[] = [];
  try {
    boxes = await findSpots(c, f, b64, spots, signal);
  } catch {
    /* without boxes the buttons stay where the writer put them */
  }
  return { kind: "ok", drawn: { picture, boxes }, looked: spots.length > 0 };
}
