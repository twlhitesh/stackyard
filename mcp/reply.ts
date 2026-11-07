// A successful result: one plain sentence first, then optional data.
import type { ToolResult } from "./errors";

export function ok(sentence: string, data?: unknown): ToolResult {
  const text = data === undefined ? sentence : `${sentence}\n\n${typeof data === "string" ? data : JSON.stringify(data, null, 2)}`;
  return { content: [{ type: "text", text }] };
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
