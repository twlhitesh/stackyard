// Recursive-descent parser for HyperTalk. Never throws; errors are plain English.

import type { ChunkType, Expr, Handler, ObjKind, ObjRef, ParseResult, RepeatForm, Script, Stmt, SyntaxError_ } from "./ast.js";
import { lex, type Token } from "./lexer.js";

export const MAX_SCRIPT_CHARS = 30000;
const MAX_ERRORS = 20;
const CHUNK_WORDS: Record<string, ChunkType> = { char: "char", character: "char", word: "word", item: "item", line: "line" };
const CHUNK_PLURALS: Record<string, ChunkType> = { chars: "char", characters: "char", words: "word", items: "item", lines: "line" };
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "last", "middle", "any", "next", "prev", "previous"];
const OBJ_WORDS: Record<string, ObjKind> = { button: "button", btn: "button", field: "field", fld: "field", card: "card", cd: "card", background: "background", bkgnd: "background", bg: "background", stack: "stack" };
/** Words that join a command together. They can never be a variable name (`put into` is a mistake, not a variable). */
const RESERVED = ["into", "before", "after", "then", "else", "end", "of", "to", "from", "by", "with", "while", "until", "times", "and", "or", "not", "is", "contains", "div", "mod"];
const CONSTS = ["true", "false", "empty", "pi", "return", "space", "tab", "comma", "quote", "cr", "lf", "linefeed", "colon"];
const THE_ZERO = ["date", "time", "seconds", "secs", "ticks", "result", "itemdelimiter", "target", "sound", "mouseh", "mousev", "mouseloc", "clickh", "clickv", "clickloc", "mouse"];
const ONE_ARG_FNS = ["length", "abs", "round", "trunc", "sqrt", "random", "number", "average", "min", "max", "sum", "exp", "ln", "sin", "cos", "tan", "atan"];

class Fail extends Error {
  constructor(public line: number, public column: number, message: string) {
    super(message);
  }
}

export class Parser {
  private toks: Token[];
  private p = 0;
  private lastLine = 1;
  errors: SyntaxError_[] = [];
  indent = new Map<number, number>();

  constructor(src: string) {
    const lx = lex(src);
    this.toks = lx.tokens;
    this.commentLines = lx.commentLines;
    for (const e of lx.errors) this.errors.push(e);
  }
  commentLines: Set<number>;

  // ---------- token helpers ----------
  private get t(): Token {
    return this.toks[this.p]!;
  }
  private at(n = 0): Token {
    return this.toks[Math.min(this.p + n, this.toks.length - 1)]!;
  }
  private next(): Token {
    const tk = this.t;
    if (tk.kind !== "eof") this.p++;
    if (tk.kind !== "nl" && tk.kind !== "eof") this.lastLine = tk.line;
    return tk;
  }
  private isW(tk: Token, ...names: string[]): boolean {
    return tk.kind === "word" && names.includes(tk.text.toLowerCase());
  }
  private w(...names: string[]): boolean {
    return this.isW(this.t, ...names);
  }
  private isOp(op: string, n = 0): boolean {
    const tk = this.at(n);
    return tk.kind === "op" && tk.text === op;
  }
  private argsEnd(): boolean {
    return this.eol() || this.w("else");
  }
  private eol(): boolean {
    return this.t.kind === "nl" || this.t.kind === "eof";
  }
  private eatW(...names: string[]): boolean {
    if (this.w(...names)) {
      this.next();
      return true;
    }
    return false;
  }
  private show(tk: Token): string {
    return tk.kind === "nl" || tk.kind === "eof" ? "the end of the line" : `\`${tk.kind === "str" ? `"${tk.text}"` : tk.text}\``;
  }
  private fail(msg: string, tk: Token = this.t): never {
    throw new Fail(tk.line, tk.col, `Line ${tk.line}: ${msg}`);
  }
  private expectW(name: string, what: string): void {
    if (!this.eatW(name)) this.fail(`I expected \`${name}\` ${what}, but found ${this.show(this.t)}.`);
  }
  private expectEol(): void {
    if (!this.eol()) this.fail(`I didn't expect ${this.show(this.t)} here. A command should end at the end of the line.`);
  }
  private skipNl(): void {
    while (this.t.kind === "nl") this.next();
  }
  private skipToEol(): void {
    while (!this.eol()) this.p++;
  }
  private ind(line: number, depth: number): void {
    if (!this.indent.has(line)) this.indent.set(line, depth);
  }

  // ---------- expressions ----------
  parseExpr(): Expr {
    let l = this.parseAnd();
    while (this.w("or")) {
      const line = this.next().line;
      l = { k: "bin", op: "or", l, r: this.parseAnd(), line };
    }
    return l;
  }
  private parseAnd(): Expr {
    let l = this.parseEquality();
    while (this.w("and")) {
      const line = this.next().line;
      l = { k: "bin", op: "and", l, r: this.parseEquality(), line };
    }
    return l;
  }
  private parseEquality(): Expr {
    let l = this.parseComparison();
    for (;;) {
      const tk = this.t;
      let op = "";
      if (this.isOp("=")) (op = "="), this.next();
      else if (this.isOp("<>")) (op = "<>"), this.next();
      else if (this.w("is")) {
        this.next();
        if (this.eatW("not")) op = "<>";
        else op = "=";
        if (this.w("a", "an")) {
          // is a number / is an integer
          this.next();
          const ty = this.next().text.toLowerCase();
          l = { k: "call", name: "$isa" + (op === "<>" ? "not" : ""), args: [l, { k: "str", v: ty }], line: tk.line };
          continue;
        }
      } else break;
      l = { k: "bin", op, l, r: this.parseComparison(), line: tk.line };
    }
    return l;
  }
  private parseComparison(): Expr {
    let l = this.parseConcat();
    for (;;) {
      const tk = this.t;
      let op = "";
      for (const o of ["<=", ">=", "<", ">"]) if (this.isOp(o)) op = o;
      if (op) this.next();
      else if (this.w("contains")) (op = "contains"), this.next();
      else if (this.w("is") && this.isW(this.at(1), "in")) (op = "in"), (this.p += 2);
      else if (this.w("is") && this.isW(this.at(1), "not") && this.isW(this.at(2), "in")) (op = "notin"), (this.p += 3);
      // a point inside a rectangle: if the clickLoc is within the rect of button "Door"
      else if (this.w("is") && this.isW(this.at(1), "within")) (op = "within"), (this.p += 2);
      else if (this.w("is") && this.isW(this.at(1), "not") && this.isW(this.at(2), "within")) (op = "notwithin"), (this.p += 3);
      else break;
      l = { k: "bin", op, l, r: this.parseConcat(), line: tk.line };
    }
    return l;
  }
  parseConcat(): Expr {
    let l = this.parseAdd();
    while (this.isOp("&") || this.isOp("&&")) {
      const tk = this.next();
      l = { k: "bin", op: tk.text, l, r: this.parseAdd(), line: tk.line };
    }
    return l;
  }
  private parseAdd(): Expr {
    let l = this.parseMul();
    while (this.isOp("+") || this.isOp("-")) {
      const tk = this.next();
      l = { k: "bin", op: tk.text, l, r: this.parseMul(), line: tk.line };
    }
    return l;
  }
  private parseMul(): Expr {
    let l = this.parseUnary();
    for (;;) {
      const tk = this.t;
      if (this.isOp("*") || this.isOp("/")) this.next();
      else if (this.w("div", "mod")) this.next();
      else break;
      l = { k: "bin", op: tk.text.toLowerCase(), l, r: this.parseUnary(), line: tk.line };
    }
    return l;
  }
  private parseUnary(): Expr {
    if (this.isOp("-")) {
      const line = this.next().line;
      return { k: "un", op: "-", e: this.parseUnary(), line };
    }
    if (this.w("not")) {
      const line = this.next().line;
      return { k: "un", op: "not", e: this.parseUnary(), line };
    }
    const base = this.parsePrimary();
    if (this.isOp("^")) {
      const line = this.next().line;
      return { k: "bin", op: "^", l: base, r: this.parseUnary(), line };
    }
    return base;
  }

  /** A small expression used for chunk indexes and object selectors. */
  private parseAtom(): Expr {
    const tk = this.t;
    if (tk.kind === "num") return this.next(), { k: "num", v: tk.text };
    if (tk.kind === "str") return this.next(), { k: "str", v: tk.text };
    if (this.isOp("(")) {
      this.next();
      const e = this.parseExpr();
      if (!this.isOp(")")) this.fail(`I expected a closing parenthesis, but found ${this.show(this.t)}.`);
      this.next();
      return e;
    }
    if (this.isOp("-") && this.at(1).kind === "num") {
      this.next();
      return { k: "num", v: "-" + this.next().text };
    }
    if (tk.kind === "word") return this.parsePrimary();
    return this.fail(`I expected a value here, but found ${this.show(tk)}.`);
  }

  private startsObjRef(n = 0): boolean {
    const tk = this.at(n);
    if (tk.kind !== "word") return false;
    const lw = tk.text.toLowerCase();
    if (lw === "me" || lw === "this") return true;
    if (lw === "target") return true;
    if (lw === "the" && this.isW(this.at(n + 1), "target")) return true;
    if (OBJ_WORDS[lw]) return true;
    if (ORDINALS.includes(lw)) {
      const nx = this.at(n + 1);
      return nx.kind === "word" && !!OBJ_WORDS[nx.text.toLowerCase()];
    }
    return false;
  }

  parseObjRef(): ObjRef {
    const tk = this.t;
    const lw = tk.text.toLowerCase();
    if (lw === "me") return this.next(), { how: "me", kind: "button" };
    if (lw === "target" || (lw === "the" && this.isW(this.at(1), "target"))) {
      this.p += lw === "the" ? 2 : 1;
      return { how: "target", kind: "button" };
    }
    if (lw === "this") {
      this.next();
      const kw = this.next();
      const kind = OBJ_WORDS[kw.text.toLowerCase()];
      if (!kind) this.fail(`I expected card, background or stack after \`this\`, but found ${this.show(kw)}.`, kw);
      return { how: "this", kind };
    }
    let ordinal: string | undefined;
    if (ORDINALS.includes(lw)) {
      ordinal = lw === "previous" ? "prev" : lw;
      this.next();
    }
    let layer: "card" | "background" | undefined;
    let kw = this.next();
    let kind = OBJ_WORDS[kw.text.toLowerCase()];
    if (!kind) this.fail(`I expected button, field, card, background or stack, but found ${this.show(kw)}.`, kw);
    if ((kind === "card" || kind === "background") && this.t.kind === "word" && ["button", "btn", "field", "fld"].includes(this.t.text.toLowerCase())) {
      layer = kind;
      kw = this.next();
      kind = OBJ_WORDS[kw.text.toLowerCase()]!;
    }
    if (ordinal) return { how: "ordinal", kind, layer, ordinal };
    if (kind === "stack") {
      if (this.t.kind === "str") return { how: "name", kind, value: this.parseAtom() };
      return { how: "this", kind };
    }
    if (this.w("id")) {
      this.next();
      return { how: "id", kind, layer, value: this.parseAtom() };
    }
    const sel = this.t;
    if (sel.kind === "str") return { how: "name", kind, layer, value: this.parseAtom() };
    if (sel.kind === "num" || this.isOp("(") || (sel.kind === "word" && !this.isW(sel, "of", "to", "into", "then", "is", "and", "or"))) {
      return { how: "number", kind, layer, value: this.parseAtom() };
    }
    return this.fail(`I expected a name or number after \`${kw.text}\`, but found ${this.show(sel)}.`);
  }

  private parseChunkOf(type: ChunkType, from: Expr | string): Expr {
    let to: Expr | undefined;
    if (typeof from !== "string" && this.w("to")) {
      this.next();
      to = this.parseAtom();
    }
    if (!this.eatW("of")) this.fail(`I expected \`of\` after the ${type} number, but found ${this.show(this.t)}.`);
    const of = this.parsePrimary();
    return { k: "chunk", chunk: { type, from, to }, of };
  }

  parsePrimary(): Expr {
    const tk = this.t;
    if (tk.kind === "num" || tk.kind === "str" || this.isOp("(") || (this.isOp("-") && this.at(1).kind === "num")) return this.parseAtom();
    if (tk.kind !== "word") return this.fail(`I expected a value here, but found ${this.show(tk)}.`);
    const lw = tk.text.toLowerCase();
    const nx = this.at(1);
    if (lw === "the") {
      // "the first word of ...", "the last card": "the" before an ordinal is only decoration.
      const after = this.at(2);
      const ordinalThing = nx.kind === "word" && ORDINALS.includes(nx.text.toLowerCase()) && after.kind === "word" && (CHUNK_WORDS[after.text.toLowerCase()] || OBJ_WORDS[after.text.toLowerCase()]);
      if (!ordinalThing) return this.parseThe();
      this.next();
      return this.parsePrimary();
    }
    if (lw === "there" && this.isW(nx, "is")) {
      // there is a card "Help" / there is no button "Go"
      this.p += 2;
      const negate = this.isW(this.t, "no") || (this.isW(this.t, "not") && this.isW(this.at(1), "a", "an"));
      if (this.isW(this.t, "not")) this.next();
      if (!this.eatW("a") && !this.eatW("an") && !this.eatW("no")) this.fail(`I expected \`a\`, \`an\` or \`no\` after \`there is\`, but found ${this.show(this.t)}.`);
      if (!this.startsObjRef()) this.fail(`I expected a card, background, button or field after \`there is a\`, such as \`there is a card "Help"\`, but found ${this.show(this.t)}.`);
      return { k: "thereIs", negate, ref: this.parseObjRef(), line: tk.line };
    }
    if (CHUNK_WORDS[lw] && (nx.kind === "num" || nx.kind === "word" || (nx.kind === "op" && nx.text === "("))) {
      this.next();
      return this.parseChunkOf(CHUNK_WORDS[lw]!, this.parseAtom());
    }
    if (ORDINALS.includes(lw) && nx.kind === "word" && CHUNK_WORDS[nx.text.toLowerCase()]) {
      this.p += 2;
      return this.parseChunkOf(CHUNK_WORDS[nx.text.toLowerCase()]!, lw);
    }
    if (this.startsObjRef()) return { k: "obj", ref: this.parseObjRef(), line: tk.line };
    if ((lw === "message" || lw === "msg") && this.isW(nx, "box", "window")) return this.p += 2, { k: "msgbox" };
    if (lw === "msg") return this.next(), { k: "msgbox" };
    if (CONSTS.includes(lw)) return this.next(), { k: "const", name: lw };
    if (nx.kind === "op" && nx.text === "(") {
      this.p += 2;
      const args: Expr[] = [];
      if (!this.isOp(")")) {
        for (;;) {
          args.push(this.parseExpr());
          if (this.isOp(",")) this.next();
          else break;
        }
      }
      if (!this.isOp(")")) this.fail(`I expected a closing parenthesis after the values for \`${tk.text}\`, but found ${this.show(this.t)}.`);
      this.next();
      return { k: "call", name: tk.text, args, line: tk.line };
    }
    if (RESERVED.includes(lw)) return this.fail(`I expected a value here, but found the word \`${tk.text}\`, which HyperTalk keeps for itself.`);
    this.next();
    return { k: "var", name: tk.text };
  }

  private parseThe(): Expr {
    const the = this.next();
    const tk = this.t;
    if (tk.kind !== "word") return this.fail(`I expected a word after \`the\`, but found ${this.show(tk)}.`);
    let lw = tk.text.toLowerCase();
    if (["long", "short", "abbrev", "abbreviated", "english"].includes(lw) && this.isW(this.at(1), "date", "time")) {
      this.next();
      lw = this.t.text.toLowerCase();
    }
    if (lw === "number" && this.isW(this.at(1), "of")) {
      this.p += 2;
      const w1 = this.t;
      const lw1 = w1.kind === "word" ? w1.text.toLowerCase() : "";
      if (CHUNK_PLURALS[lw1]) {
        this.next();
        if (!this.eatW("of") && !this.eatW("in")) this.fail(`I expected \`of\` or \`in\` after \`the number of ${lw1}\`, but found ${this.show(this.t)}.`);
        return { k: "count", type: CHUNK_PLURALS[lw1]!, of: this.parsePrimary() };
      }
      if (lw1 === "this" && this.isW(this.at(1), "card")) return this.p += 2, { k: "prop", name: "number", of: { how: "this", kind: "card" }, line: the.line };
      if (["cards", "buttons", "fields", "backgrounds"].includes(lw1)) return this.next(), { k: "countObj", kind: lw1 === "cards" ? "cards" : (OBJ_WORDS[lw1.slice(0, -1)] as ObjKind), what: lw1 };
      if (["card", "background", "bkgnd", "bg"].includes(lw1) && this.t.kind === "word") {
        const kind = OBJ_WORDS[lw1]!;
        this.next();
        const what = this.t.kind === "word" ? this.next().text.toLowerCase() : "";
        return { k: "countObj", kind, what };
      }
      return this.fail(`I expected cards, buttons, fields, words, items, lines or chars after \`the number of\`, but found ${this.show(w1)}.`);
    }
    this.next();
    if (THE_ZERO.includes(lw) && !this.isW(this.t, "of")) return { k: "fn", name: lw, line: tk.line };
    if (!this.isW(this.t, "of")) return { k: "prop", name: lw, line: tk.line };
    this.next();
    if (!ONE_ARG_FNS.includes(lw) && this.startsObjRef()) return { k: "prop", name: lw, of: this.parseObjRef(), line: tk.line };
    return { k: "fn", name: lw, arg: this.parsePrimary(), line: tk.line };
  }

  // ---------- statements ----------
  private parseContainer(): Expr {
    const first = this.t;
    const e = this.parsePrimary();
    if (e.k === "var" || e.k === "chunk" || e.k === "msgbox" || (e.k === "obj" && e.ref.kind === "field")) return e;
    // a single built-in word such as `target`, `me` or `pi` used as if it were a variable name
    if (first.kind === "word" && this.t.line === first.line && this.p > 0 && this.at(-1) === first) {
      return this.fail(`\`${first.text}\` is a word HyperTalk keeps for itself, so it can't hold a value. Use another name for the variable, like \`secret${first.text[0]!.toUpperCase()}${first.text.slice(1)}\`.`, first);
    }
    return this.fail("I can only put things into a variable, a field or the message box.");
  }

  private parseArgs(): Expr[] {
    const args: Expr[] = [];
    if (this.argsEnd()) return args;
    for (;;) {
      args.push(this.parseExpr());
      if (this.isOp(",")) this.next();
      else break;
    }
    return args;
  }

  private record(e: Fail): void {
    if (this.errors.length < MAX_ERRORS) this.errors.push({ line: e.line, column: e.column, message: e.message });
  }

  parseBlockPublic(): Stmt[] {
    return this.parseBlock(0, false);
  }
  atEnd(): boolean {
    this.skipNl();
    return this.t.kind === "eof";
  }

  private parseBlock(d: number, allowElse: boolean): Stmt[] {
    const out: Stmt[] = [];
    for (;;) {
      this.skipNl();
      if (this.t.kind === "eof" || this.w("end") || (allowElse && this.w("else"))) return out;
      try {
        out.push(this.parseStatement(d));
        this.expectEol();
      } catch (e) {
        if (!(e instanceof Fail)) throw e;
        this.record(e);
        this.skipToEol();
        if (this.errors.length >= MAX_ERRORS) return out;
      }
    }
  }

  parseStatement(d: number): Stmt {
    const tk = this.t;
    if (tk.kind !== "word") return this.fail(`I didn't expect ${this.show(tk)} at the start of a line. A command should start with a word like put, go or set.`);
    const line = tk.line;
    this.ind(line, d);
    const lw = tk.text.toLowerCase();
    const mk = (s: object): Stmt => ({ ...s, line, endLine: this.lastLine }) as Stmt;
    this.next();
    switch (lw) {
      case "put": {
        const value = this.parseExpr();
        if (this.w("into", "before", "after")) {
          const prep = this.next().text.toLowerCase() as "into" | "before" | "after";
          return mk({ k: "put", value, prep, dest: this.parseContainer() });
        }
        return mk({ k: "put", value });
      }
      case "get":
        return mk({ k: "get", e: this.parseExpr() });
      case "set": {
        this.eatW("the");
        const prop = this.next();
        if (prop.kind !== "word") this.fail(`I expected the name of a property after \`set\`, but found ${this.show(prop)}.`, prop);
        let of: ObjRef | undefined;
        if (this.eatW("of")) of = this.parseObjRef();
        this.expectW("to", `after the property \`${prop.text}\``);
        // a point or a rectangle may be written as a bare list: set the loc of me to 100, 50
        let value = this.parseExpr();
        while (this.isOp(",")) {
          this.next();
          const line = prop.line;
          value = { k: "bin", op: "&", l: { k: "bin", op: "&", l: value, r: { k: "str", v: "," }, line }, r: this.parseExpr(), line };
        }
        return mk({ k: "set", prop: prop.text.toLowerCase(), of, value });
      }
      case "go":
        return mk({ k: "go", target: this.parseGo() });
      case "find":
        while (this.w("whole", "word", "words", "chars", "characters", "string")) this.next();
        return mk({ k: "find", text: this.parseConcat() });
      case "show":
      case "hide":
        return mk({ k: "showhide", show: lw === "show", ref: this.parseObjRef() });
      case "answer": {
        const text = this.parseConcat();
        const buttons: Expr[] = [];
        if (this.eatW("with")) {
          buttons.push(this.parseConcat());
          while (this.w("or") && buttons.length < 3) (this.next(), buttons.push(this.parseConcat()));
        }
        return mk({ k: "answer", text, buttons });
      }
      case "ask": {
        const text = this.parseConcat();
        return mk({ k: "ask", text, dflt: this.eatW("with") ? this.parseConcat() : undefined });
      }
      case "beep":
        return mk({ k: "beep", times: this.argsEnd() ? undefined : this.parseExpr() });
      case "play":
        return mk({ k: "play", sound: this.parseConcat() });
      case "visual": {
        this.eatW("effect");
        const words: string[] = [];
        while (!this.eol()) words.push(this.next().text.toLowerCase());
        return mk({ k: "visual", words: words.join(" ") });
      }
      case "wait": {
        if (this.w("until", "while")) {
          const until = this.next().text.toLowerCase() === "until";
          return mk({ k: "wait", unit: "ticks", cond: { until, e: this.parseExpr() } });
        }
        const amount = this.parseExpr();
        let unit: "seconds" | "ticks" = "ticks";
        if (this.w("tick", "ticks")) this.next();
        else if (this.w("second", "seconds", "sec", "secs")) (this.next(), (unit = "seconds"));
        return mk({ k: "wait", amount, unit });
      }
      case "add":
      case "subtract": {
        const value = this.parseExpr();
        this.expectW(lw === "add" ? "to" : "from", `after the number to ${lw}`);
        return mk({ k: "arith", op: lw, value, dest: this.parseContainer() });
      }
      case "multiply":
      case "divide": {
        const dest = this.parseContainer();
        this.expectW("by", `after the thing to ${lw}`);
        return mk({ k: "arith", op: lw, value: this.parseExpr(), dest });
      }
      case "send": {
        const message = this.t.kind === "word" && this.isW(this.at(1), "to") ? { k: "str" as const, v: this.next().text } : this.parseExpr();
        this.expectW("to", "after the message to send");
        return mk({ k: "send", message, to: this.parseObjRef() });
      }
      case "pass": {
        const nm = this.next();
        if (nm.kind !== "word") this.fail(`I expected a message name after \`pass\`, but found ${this.show(nm)}.`, nm);
        return mk({ k: "pass", name: nm.text });
      }
      case "exit": {
        const nm = this.next();
        if (nm.kind !== "word") this.fail(`I expected \`repeat\` or a handler name after \`exit\`, but found ${this.show(nm)}.`, nm);
        return mk({ k: "exit", what: nm.text.toLowerCase() });
      }
      case "next":
        this.expectW("repeat", "after `next`");
        return mk({ k: "nextRepeat" });
      case "global": {
        const names: string[] = [];
        do {
          const nm = this.next();
          if (nm.kind !== "word") this.fail(`I expected a variable name after \`global\`, but found ${this.show(nm)}.`, nm);
          names.push(nm.text);
        } while (this.isOp(",") && (this.next(), true));
        return mk({ k: "global", names });
      }
      case "return":
        return mk({ k: "return", e: this.argsEnd() ? undefined : this.parseExpr() });
      case "lock":
        this.expectW("screen", "after `lock`");
        return mk({ k: "lock" });
      case "unlock": {
        this.expectW("screen", "after `unlock`");
        let effect: string | undefined;
        if (this.eatW("with")) {
          this.eatW("visual");
          this.eatW("effect");
          const ws: string[] = [];
          while (!this.eol()) ws.push(this.next().text.toLowerCase());
          effect = ws.join(" ");
        }
        return mk({ k: "unlock", effect });
      }
      case "delete": {
        const at = this.t;
        const target = this.parsePrimary();
        if (target.k !== "chunk") return this.fail("I can only delete part of some text, such as `delete line 2 of field \"List\"` or `delete the last word of x`.", at);
        return mk({ k: "delete", chunk: target });
      }
      case "sort": {
        // sort [the] [lines|items] [of] <container> [ascending|descending] [text|numeric], the options in any order
        this.eatW("the");
        let type: "line" | "item" = "line";
        if (this.w("lines", "items")) {
          type = this.next().text.toLowerCase() === "items" ? "item" : "line";
          this.expectW("of", `after \`sort ${type}s\``);
        }
        const container = this.parseContainer();
        if (container.k === "chunk") this.fail("Sort a whole field or variable, such as `sort lines of field \"List\"`.");
        let descending = false;
        let numeric = false;
        while (this.w("ascending", "descending", "text", "numeric")) {
          const o = this.next().text.toLowerCase();
          if (o === "descending") descending = true;
          if (o === "ascending") descending = false;
          if (o === "numeric") numeric = true;
          if (o === "text") numeric = false;
        }
        return mk({ k: "sort", type, container, descending, numeric });
      }
      case "push":
      case "pop":
        this.expectW("card", `after \`${lw}\``);
        return mk({ k: lw });
      case "if":
        return this.parseIf(d, line);
      case "repeat":
        return this.parseRepeat(d, line);
      case "else":
        return this.fail("I found `else` without a matching `if`.", tk);
      case "end":
        return this.fail("I found `end` here but nothing is open to end.", tk);
      case "on":
      case "function":
        return this.fail(`I found \`${lw}\` inside another handler. A handler has to be finished with \`end\` before the next one starts.`, tk);
      default:
        return mk({ k: "callCmd", name: tk.text, args: this.parseArgs() });
    }
  }

  private parseGo(): import("./ast.js").GoTarget {
    this.eatW("to");
    this.eatW("the");
    if (this.eatW("back")) return { how: "back" };
    const lw = this.t.kind === "word" ? this.t.text.toLowerCase() : "";
    if (["next", "prev", "previous", "first", "last"].includes(lw) && (this.isW(this.at(1), "card", "cd") || this.at(1).kind === "nl" || this.at(1).kind === "eof")) {
      this.next();
      this.eatW("card", "cd");
      return { how: "pos", which: lw === "previous" ? "prev" : (lw as "next" | "prev" | "first" | "last") };
    }
    this.eatW("card", "cd");
    if (this.eatW("id")) return { how: "card", by: "id", value: this.parseAtom() };
    if (this.eol()) this.fail("I expected which card to go to, such as `go to card 2` or `go next card`.");
    const value = this.parseConcat();
    return { how: "card", by: value.k === "str" ? "name" : "number", value };
  }

  private parseIf(d: number, line: number): Stmt {
    const cond = this.parseExpr();
    this.expectW("then", "after the condition");
    return this.parseIfRest(d, line, cond);
  }

  private parseIfRest(d: number, line: number, cond: Expr): Stmt {
    const stmt = (then: Stmt[], els?: Stmt[], elseLine?: number): Stmt => ({ k: "if", cond, then, else: els, elseLine, line, endLine: this.lastLine });
    if (!this.eol()) {
      // one-line form: if c then stmt [else stmt]
      const thenS = this.parseStatement(d);
      const save = this.p;
      let sawNl = false;
      if (this.t.kind === "nl") {
        this.skipNl();
        sawNl = true;
      }
      if (this.w("else") && !this.isW(this.at(1), "if") && this.at(1).kind !== "nl") {
        const elseLine = this.next().line;
        this.ind(elseLine, d);
        return stmt([thenS], [this.parseStatement(d)], elseLine);
      }
      if (sawNl) this.p = save;
      return stmt([thenS]);
    }
    const then = this.parseBlock(d + 1, true);
    let els: Stmt[] | undefined;
    let elseLine: number | undefined;
    if (this.w("else")) {
      const et = this.next();
      elseLine = et.line;
      this.ind(elseLine, d);
      if (this.w("if")) {
        const l2 = this.next().line;
        const c2 = this.parseExpr();
        this.expectW("then", "after the condition");
        els = [this.parseIfRest(d, l2, c2)];
        return stmt(then, els, elseLine);
      }
      if (!this.eol()) els = [this.parseStatement(d + 1)];
      else els = this.parseBlock(d + 1, false);
    }
    this.finishEnd("if", line, d);
    return stmt(then, els, elseLine);
  }

  private finishEnd(what: string, openLine: number, d: number): void {
    if (this.w("end")) {
      const e = this.next();
      if (!this.isW(this.t, what)) this.fail(`I expected \`end ${what}\` to finish the \`${what}\` on line ${openLine}, but found \`end ${this.eol() ? "" : this.t.text}\`.`, e);
      this.next();
      this.ind(e.line, d);
      return;
    }
    this.fail(`I expected \`end ${what}\` to finish the \`${what}\` on line ${openLine}, but the script ended first.`, this.t);
  }

  private parseRepeat(d: number, line: number): Stmt {
    let form: RepeatForm;
    if (this.eol() || this.eatW("forever")) form = { t: "forever" };
    else if (this.eatW("while")) form = { t: "while", cond: this.parseExpr() };
    else if (this.eatW("until")) form = { t: "until", cond: this.parseExpr() };
    else if (this.eatW("with")) {
      const v = this.next();
      if (v.kind !== "word") this.fail(`I expected a variable name after \`repeat with\`, but found ${this.show(v)}.`, v);
      if (!this.isOp("=")) this.fail(`I expected \`=\` after \`repeat with ${v.text}\`, but found ${this.show(this.t)}.`);
      this.next();
      const from = this.parseExpr();
      const down = this.eatW("down");
      this.expectW("to", "in the `repeat with` line");
      form = { t: "with", v: v.text, from, to: this.parseExpr(), down };
    } else {
      // repeat [for] <number> [times]: both little words are optional, as in HyperTalk 2.2
      this.eatW("for");
      const n = this.parseExpr();
      this.eatW("times");
      form = { t: "times", n };
    }
    this.expectEol();
    const body = this.parseBlock(d + 1, false);
    this.finishEnd("repeat", line, d);
    return { k: "repeat", form, body, line, endLine: this.lastLine };
  }

  // ---------- handlers and scripts ----------
  parseHandlers(): Handler[] {
    const out: Handler[] = [];
    for (;;) {
      this.skipNl();
      if (this.t.kind === "eof" || this.errors.length >= MAX_ERRORS) return out;
      try {
        if (!this.w("on", "function")) {
          this.fail("Commands have to live inside a handler such as `on mouseUp` ... `end mouseUp`.");
        }
        const kw = this.next();
        const nameTok = this.next();
        if (nameTok.kind !== "word") this.fail(`I expected a name after \`${kw.text}\`, but found ${this.show(nameTok)}.`, nameTok);
        const params: string[] = [];
        while (!this.eol()) {
          const pt = this.next();
          if (pt.kind !== "word") this.fail(`I expected a parameter name, but found ${this.show(pt)}.`, pt);
          params.push(pt.text);
          if (this.isOp(",")) this.next();
        }
        this.ind(kw.line, 0);
        const body = this.parseBlock(1, false);
        if (!this.w("end")) {
          this.fail(`I expected \`end ${nameTok.text}\` to finish \`${kw.text.toLowerCase()} ${nameTok.text}\`, but the script ended first.`, kw);
        }
        const endTok = this.next();
        const endName = this.t;
        if (endName.kind !== "word" || endName.text.toLowerCase() !== nameTok.text.toLowerCase()) {
          this.fail(`I expected \`end ${nameTok.text}\` to finish \`${kw.text.toLowerCase()} ${nameTok.text}\` on line ${kw.line}, but found \`end ${this.eol() ? "" : endName.text}\`.`, endTok);
        }
        this.next();
        this.ind(endTok.line, 0);
        out.push({ kind: kw.text.toLowerCase() as "on" | "function", name: nameTok.text, params, body, line: kw.line, endLine: endTok.line });
        this.expectEol();
      } catch (e) {
        if (!(e instanceof Fail)) throw e;
        this.record(e);
        // skip to the next line that starts a handler
        for (;;) {
          this.skipToEol();
          this.skipNl();
          if ((this.t.kind as string) === "eof" || this.w("on", "function")) break;
        }
      }
    }
  }
}

export function parseScript(src: string): ParseResult {
  if (src.length > MAX_SCRIPT_CHARS) {
    return { ok: false, errors: [{ line: 1, column: 1, message: `This script is longer than ${MAX_SCRIPT_CHARS.toLocaleString("en-US")} characters, which is the most Stackyard allows.` }] };
  }
  try {
    const ps = new Parser(src);
    const handlers = ps.parseHandlers();
    if (ps.errors.length) return { ok: false, errors: ps.errors };
    const script: Script = { handlers, commentLines: ps.commentLines, indent: ps.indent, lineCount: src.split("\n").length };
    return { ok: true, script };
  } catch {
    return { ok: false, errors: [{ line: 1, column: 1, message: "I couldn't read this script." }] };
  }
}

/** Parse one or more lines typed in the message box (no handler wrapper). */
export function parseStatements(src: string): { ok: true; stmts: Stmt[] } | { ok: false; errors: SyntaxError_[] } {
  if (src.length > 2000) return { ok: false, errors: [{ line: 1, column: 1, message: "That line is too long for the message box." }] };
  try {
    const ps = new Parser(src);
    const stmts = ps.parseBlockPublic();
    if (ps.errors.length) return { ok: false, errors: ps.errors };
    return { ok: true, stmts };
  } catch {
    return { ok: false, errors: [{ line: 1, column: 1, message: "I couldn't read that line." }] };
  }
}

/** Parse a single expression (message box). */
export function parseExpression(src: string): Expr | null {
  try {
    const ps = new Parser(src);
    const e = ps.parseExpr();
    return ps.errors.length === 0 && ps.atEnd() ? e : null;
  } catch {
    return null;
  }
}
