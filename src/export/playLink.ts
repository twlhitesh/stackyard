// Play links: a stack squeezed into the part of a web address after the #, which browsers never send to a server.
// Format: <page address>#play=<base64url of the stack's JSON, compressed with raw deflate>
// Compression uses the browser's own CompressionStream (also in Node), so nothing is loaded from anywhere.

import { MAX_STACK_BYTES, loadStackText, saveStackText, type LoadResult } from "../model/schema";
import type { Stack } from "../model/types";
import { validateStack } from "../validator/validate";

export const PLAY_PREFIX = "#play=";
/** The most characters of compressed data a play link may carry (Requirement 32.1). */
export const MAX_PLAY_CHARS = 8000;

const NO_COMPRESSION = "This browser can't make or open play links. Use File > Export as one file instead, and share that file.";
const DAMAGED = "This play link is damaged or cut short, so I can't open it. Ask the person who sent it to make a new one.";

export const isPlayHash = (hash: string): boolean => hash.startsWith(PLAY_PREFIX);
const supported = (): boolean => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

class TooBig extends Error {}

/** Push bytes through a compression stream. Stops with TooBig if the result passes `cap` bytes. */
async function transform(input: Uint8Array, ts: CompressionStream | DecompressionStream, cap: number): Promise<Uint8Array> {
  const writer = ts.writable.getWriter();
  const writing = writer.write(input as Uint8Array<ArrayBuffer>).then(() => writer.close()).catch(() => undefined);
  const reader = ts.readable.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > cap) {
      await reader.cancel().catch(() => undefined);
      throw new TooBig();
    }
    parts.push(value);
  }
  await writing;
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new Error("not base64url");
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** The compressed, text-safe form of a stack: what goes after `#play=`. */
export async function encodePlayData(stack: Stack): Promise<string> {
  const bytes = new TextEncoder().encode(saveStackText(stack));
  return toBase64Url(await transform(bytes, new CompressionStream("deflate-raw"), Infinity));
}

/** The stack's JSON text from the data after `#play=`. Throws if the data is damaged or unreasonably big. */
export async function decodePlayData(data: string): Promise<string> {
  const packed = await transform(fromBase64Url(data), new DecompressionStream("deflate-raw"), MAX_STACK_BYTES * 2);
  return new TextDecoder("utf-8", { fatal: true }).decode(packed);
}

const where = (i: { where: string; line?: number }) => `${i.where}${i.line ? `, line ${i.line}` : ""}`;

export type PlayLinkResult = { ok: true; url: string; chars: number } | { ok: false; message: string };

/** Make a play link for a stack, or explain in plain words why not. `base` is the page address without any #. */
export async function createPlayLink(stack: Stack, base: string): Promise<PlayLinkResult> {
  if (!supported()) return { ok: false, message: NO_COMPRESSION };
  const data = await encodePlayData(stack);
  if (data.length > MAX_PLAY_CHARS) {
    return { ok: false, message: `This stack is too big for a play link: it needs ${data.length.toLocaleString("en-US")} characters and the limit is ${MAX_PLAY_CHARS.toLocaleString("en-US")}. Use File > Export as one file instead, and share that file.` };
  }
  const checked = await validateStack(stack);
  if (!checked.ok) return { ok: false, message: `This stack has a problem, so people could not play it from a link. First fix this: ${where(checked.issues[0]!)}: ${checked.issues[0]!.message}` };
  return { ok: true, url: base.split("#")[0] + PLAY_PREFIX + data, chars: data.length };
}

/**
 * Open the stack inside a play link. The data is untrusted: it must unpack, pass the same schema checks as an
 * imported file (Requirement 26) and then pass the Validator, before anything in it runs.
 */
export async function readPlayLink(hash: string): Promise<LoadResult> {
  if (!supported()) return { ok: false, error: NO_COMPRESSION };
  const data = hash.startsWith(PLAY_PREFIX) ? hash.slice(PLAY_PREFIX.length).trim() : "";
  if (!data) return { ok: false, error: "This play link has no stack in it." };
  if (data.length > MAX_PLAY_CHARS) return { ok: false, error: `This play link is longer than ${MAX_PLAY_CHARS.toLocaleString("en-US")} characters, which is the most I open.` };
  let text: string;
  try {
    text = await decodePlayData(data);
  } catch (e) {
    return { ok: false, error: e instanceof TooBig ? "This play link holds far more than a small stack should, so I did not open it." : DAMAGED };
  }
  const loaded = loadStackText(text);
  if (!loaded.ok) return loaded;
  const checked = await validateStack(loaded.stack);
  if (!checked.ok) return { ok: false, error: `I did not open this stack because it has a problem: ${where(checked.issues[0]!)}: ${checked.issues[0]!.message}` };
  return loaded;
}
