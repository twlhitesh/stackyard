// Re-indents a script. Only the spaces at the start and end of lines change.

import { parseScript } from "./parser";
import type { SyntaxError_ } from "./ast";

export type FormatResult = { ok: true; text: string } | { ok: false; errors: SyntaxError_[] };

export function formatScript(src: string): FormatResult {
  const parsed = parseScript(src);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const { indent } = parsed.script;
  const rawLines = src.replace(/\r\n?/g, "\n").split("\n");
  const mappedLines = [...indent.keys()].sort((a, b) => a - b);
  const out: string[] = [];
  let prevLevel = 0;
  for (let i = 0; i < rawLines.length; i++) {
    const lineNo = i + 1;
    const text = rawLines[i]!.replace(/^[ \t]+|[ \t]+$/g, "");
    if (text === "") {
      out.push("");
      continue;
    }
    let level: number;
    if (indent.has(lineNo)) {
      level = indent.get(lineNo)!;
      prevLevel = level;
    } else if (text.startsWith("--")) {
      const nextMapped = mappedLines.find((l) => l > lineNo);
      level = nextMapped === undefined ? 0 : indent.get(nextMapped)!;
    } else {
      level = prevLevel + 1; // continuation of the line above
    }
    out.push("  ".repeat(level) + text);
  }
  return { ok: true, text: out.join("\n") };
}
