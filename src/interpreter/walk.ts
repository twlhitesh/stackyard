// Visits every statement and expression in a script. Used by the Validator and reports.

import type { Expr, Handler, ObjRef, Stmt } from "./ast.js";

export interface Visitor {
  stmt?(s: Stmt, handler: Handler): void;
  expr?(e: Expr, line: number, handler: Handler): void;
  objRef?(r: ObjRef, line: number, handler: Handler): void;
}

export function walkHandler(h: Handler, v: Visitor): void {
  const objRef = (r: ObjRef | undefined, line: number) => {
    if (!r) return;
    v.objRef?.(r, line, h);
    if (r.value) expr(r.value, line);
  };
  const expr = (e: Expr | undefined, line: number): void => {
    if (!e) return;
    v.expr?.(e, line, h);
    switch (e.k) {
      case "bin":
        expr(e.l, e.line);
        expr(e.r, e.line);
        break;
      case "un":
        expr(e.e, e.line);
        break;
      case "call":
        e.args.forEach((a) => expr(a, e.line));
        break;
      case "chunk":
        if (typeof e.chunk.from !== "string") expr(e.chunk.from, line);
        expr(e.chunk.to, line);
        expr(e.of, line);
        break;
      case "count":
        expr(e.of, line);
        break;
      case "obj":
        objRef(e.ref, e.line);
        break;
      case "prop":
        objRef(e.of, e.line);
        break;
      case "fn":
        expr(e.arg, e.line);
        break;
      case "thereIs":
        // `there is a card "Help"` asks whether it exists, so a missing one is not a mistake: only its name is visited
        expr(e.ref.value, e.line);
        break;
    }
  };
  const stmts = (list: Stmt[]): void => list.forEach(stmt);
  const stmt = (s: Stmt): void => {
    v.stmt?.(s, h);
    const l = s.line;
    switch (s.k) {
      case "put":
        expr(s.value, l);
        expr(s.dest, l);
        break;
      case "get":
        expr(s.e, l);
        break;
      case "set":
        objRef(s.of, l);
        expr(s.value, l);
        break;
      case "go":
        if (s.target.how === "card") expr(s.target.value, l);
        break;
      case "find":
        expr(s.text, l);
        break;
      case "showhide":
        objRef(s.ref, l);
        break;
      case "answer":
        expr(s.text, l);
        s.buttons.forEach((b) => expr(b, l));
        break;
      case "ask":
        expr(s.text, l);
        expr(s.dflt, l);
        break;
      case "beep":
        expr(s.times, l);
        break;
      case "play":
        expr(s.sound, l);
        break;
      case "wait":
        expr(s.amount, l);
        expr(s.cond?.e, l);
        break;
      case "arith":
        expr(s.value, l);
        expr(s.dest, l);
        break;
      case "send":
        expr(s.message, l);
        objRef(s.to, l);
        break;
      case "return":
        expr(s.e, l);
        break;
      case "if":
        expr(s.cond, l);
        stmts(s.then);
        if (s.else) stmts(s.else);
        break;
      case "repeat": {
        const f = s.form;
        if (f.t === "times") expr(f.n, l);
        else if (f.t === "while" || f.t === "until") expr(f.cond, l);
        else if (f.t === "with") {
          expr(f.from, l);
          expr(f.to, l);
        }
        stmts(s.body);
        break;
      }
      case "callCmd":
        s.args.forEach((a) => expr(a, l));
        break;
      case "delete":
        expr(s.chunk, l);
        break;
      case "sort":
        expr(s.container, l);
        break;
    }
  };
  stmts(h.body);
}

/** Deepest nesting of if/repeat blocks inside a handler. */
export function nestingDepth(stmts: Stmt[]): number {
  let max = 0;
  for (const s of stmts) {
    if (s.k === "if") {
      const inner = Math.max(nestingDepth(s.then), s.else ? nestingDepth(s.else) : 0);
      // `else if` chains are not extra levels
      const chained = s.else?.length === 1 && s.else[0]!.k === "if" && s.else[0]!.line === s.elseLine;
      max = Math.max(max, 1 + (chained ? Math.max(nestingDepth(s.then), nestingDepth(s.else!) - 1) : inner));
    } else if (s.k === "repeat") max = Math.max(max, 1 + nestingDepth(s.body));
  }
  return max;
}
