// Turns HyperTalk text into tokens. Never throws; problems come back as errors.

export type TokKind = "word" | "num" | "str" | "op" | "nl" | "eof";

export interface Token {
  kind: TokKind;
  text: string; // original spelling (string tokens: the text without quotes)
  line: number; // 1-based
  col: number; // 1-based
}

export interface LexError {
  line: number;
  column: number;
  message: string;
}

export interface LexResult {
  tokens: Token[];
  errors: LexError[];
  /** Lines that hold only a comment (used to check handler descriptions). */
  commentLines: Set<number>;
}

const TWO_CHAR_OPS = ["<>", "<=", ">=", "&&"];
const ONE_CHAR_OPS = "+-*/^=<>()&,";
const ALIASES: Record<string, string> = { "≠": "<>", "≤": "<=", "≥": ">=" };

export function lex(src: string): LexResult {
  const tokens: Token[] = [];
  const errors: LexError[] = [];
  const commentLines = new Set<number>();
  let i = 0;
  let line = 1;
  let col = 1;
  let lineHasCode = false;

  const push = (kind: TokKind, text: string, l: number, c: number) => {
    tokens.push({ kind, text, line: l, col: c });
    if (kind !== "nl") lineHasCode = true;
  };
  const newline = () => {
    push("nl", "\n", line, col);
    lineHasCode = false;
    line++;
    col = 1;
  };

  while (i < src.length) {
    const ch = src[i]!;
    if (ch === "\r") {
      i++;
      continue;
    }
    if (ch === "\n") {
      newline();
      i++;
      continue;
    }
    if (ch === " " || ch === "\t") {
      i++;
      col++;
      continue;
    }
    if (ch === "¬") {
      // line continuation: skip the rest of this line including its newline
      i++;
      while (i < src.length && src[i] !== "\n") i++;
      if (i < src.length) {
        i++;
        line++;
        col = 1;
      }
      continue;
    }
    if (ch === "-" && src[i + 1] === "-") {
      if (!lineHasCode) commentLines.add(line);
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    const startCol = col;
    if (ch === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"' && src[j] !== "\n") j++;
      if (src[j] !== '"') {
        errors.push({ line, column: startCol, message: `Line ${line}: this quote has no closing quote on the same line.` });
        col += j - i;
        i = j;
        continue;
      }
      push("str", src.slice(i + 1, j), line, startCol);
      col += j - i + 1;
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i;
      while (j < src.length && /[0-9]/.test(src[j]!)) j++;
      if (src[j] === "." && /[0-9]/.test(src[j + 1] ?? "")) {
        j++;
        while (j < src.length && /[0-9]/.test(src[j]!)) j++;
      }
      push("num", src.slice(i, j), line, startCol);
      col += j - i;
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j]!)) j++;
      push("word", src.slice(i, j), line, startCol);
      col += j - i;
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (TWO_CHAR_OPS.includes(two)) {
      push("op", two, line, startCol);
      i += 2;
      col += 2;
      continue;
    }
    if (ALIASES[ch]) {
      push("op", ALIASES[ch]!, line, startCol);
      i++;
      col++;
      continue;
    }
    if (ONE_CHAR_OPS.includes(ch)) {
      push("op", ch, line, startCol);
      i++;
      col++;
      continue;
    }
    errors.push({ line, column: startCol, message: `Line ${line}: I don't understand the character "${ch}".` });
    i++;
    col++;
  }
  tokens.push({ kind: "nl", text: "\n", line, col });
  tokens.push({ kind: "eof", text: "", line, col });
  return { tokens, errors, commentLines };
}
