// Runs HyperTalk handlers against a stack. Pure TypeScript: all side effects go through the Host.

import type { Expr, Handler, ObjRef, Script, Stmt } from "./ast.js";
import { parseExpression, parseScript, parseStatements } from "./parser.js";
import { arithNum, asBool, compareValues, fmtBool, fmtNum, HyperTalkError, MAX_VALUE_CHARS, toNum } from "./values.js";
import { countChunks, deleteChunk, getChunk, ordinalIndex, putChunk, sortChunks } from "./chunks.js";
import { callBuiltin } from "./builtins.js";
import { ICON_NAMES } from "../model/icons.js";
import { SOUND_NAMES, type Host } from "./host.js";
import type { Background, Button, Card, Field, ObjectRef, Part, Stack } from "../model/types.js";

export const MAX_STATEMENTS = 1_000_000;
export const MAX_DEPTH = 256;
export const PROP_NAMES = ["name", "shortname", "id", "number", "script", "visible", "enabled", "hilite", "highlight", "autohilite", "showname", "icon", "family", "locktext", "sharedtext", "style", "textfont", "textsize", "textstyle", "left", "top", "width", "height", "loc", "location", "rect", "rectangle", "itemdelimiter"];

export interface Frame {
  me: ObjectRef;
  target: ObjectRef;
  handler: string;
  locals: Map<string, string>;
  globalNames: Set<string>;
  ctl: "" | "next" | "exitRepeat" | "exitHandler" | "pass" | "return";
  returnValue: string;
  line: number;
}

export type Located = { part: Part; layer: "card" | "background"; owner: number };

export class Runner {
  stack: Stack;
  host: Host;
  currentCardId: number;
  globals = new Map<string, string>();
  itemDelimiter = ",";
  result = "";
  msgBox = "";
  backStack: number[] = [];
  /** cards remembered by `push card`, most recent last */
  pushed: number[] = [];
  pendingEffect: { effect: string; speed: string } | null = null;
  lastFind: { text: string; cardId: number; partId: number; end: number } | null = null;
  /** Lower in the Validator so a dry run cannot take long. */
  statementLimit = MAX_STATEMENTS;
  private locked = 0;
  private depth = 0;
  private statements = 0;
  private stopFlag = false;
  private cache = new Map<string, ReturnType<typeof parseScript>>();
  private startedAt = Date.now();

  constructor(stack: Stack, host: Host, startCardId?: number) {
    this.stack = stack;
    this.host = host;
    this.currentCardId = startCardId ?? stack.cards[0]!.id;
  }

  /** Ask the current Run to stop as soon as possible (Ctrl+Period). */
  requestStop(): void {
    this.stopFlag = true;
  }
  get stopRequested(): boolean {
    return this.stopFlag;
  }

  // ---------- objects ----------
  card(id: number): Card | undefined {
    return this.stack.cards.find((c) => c.id === id);
  }
  get currentCard(): Card {
    return this.card(this.currentCardId) ?? this.stack.cards[0]!;
  }
  background(id: number): Background | undefined {
    return this.stack.backgrounds.find((b) => b.id === id);
  }
  get currentBackground(): Background {
    return this.background(this.currentCard.background) ?? this.stack.backgrounds[0]!;
  }

  partsOf(layer: "card" | "background", owner: number): Part[] {
    return (layer === "card" ? this.card(owner)?.parts : this.background(owner)?.parts) ?? [];
  }

  findPart(partId: number): Located | undefined {
    for (const c of this.stack.cards) {
      const p = c.parts.find((x) => x.id === partId);
      if (p) return { part: p, layer: "card", owner: c.id };
    }
    for (const b of this.stack.backgrounds) {
      const p = b.parts.find((x) => x.id === partId);
      if (p) return { part: p, layer: "background", owner: b.id };
    }
    return undefined;
  }

  scriptOf(o: ObjectRef): string {
    switch (o.type) {
      case "stack":
        return this.stack.script;
      case "card":
        return this.card(o.id)?.script ?? "";
      case "background":
        return this.background(o.id)?.script ?? "";
      case "part":
        return this.findPart(o.id)?.part.script ?? "";
    }
  }

  describe(o: ObjectRef): string {
    switch (o.type) {
      case "stack":
        return `stack "${this.stack.name}"`;
      case "card": {
        const c = this.card(o.id);
        return c?.name ? `card "${c.name}"` : `card id ${o.id}`;
      }
      case "background": {
        const b = this.background(o.id);
        return b?.name ? `background "${b.name}"` : `background id ${o.id}`;
      }
      case "part": {
        const p = this.findPart(o.id)?.part;
        if (!p) return `part id ${o.id}`;
        const kind = p.kind === "graphic" ? "graphic" : p.kind;
        return p.name ? `${kind} "${p.name}"` : `${kind} id ${p.id}`;
      }
    }
  }

  /** The Message_Path: the object, then card, background, stack. */
  pathFrom(o: ObjectRef): ObjectRef[] {
    const card: ObjectRef = { type: "card", id: this.currentCardId };
    const bg: ObjectRef = { type: "background", id: this.currentCard.background };
    const stack: ObjectRef = { type: "stack" };
    switch (o.type) {
      case "part":
        return [o, card, bg, stack];
      case "card":
        return [o, { type: "background", id: this.card(o.id)?.background ?? bg.id }, stack];
      case "background":
        return [o, stack];
      default:
        return [stack];
    }
  }

  /** Whether the current card, its background or the stack has a handler for this message (cheap: no parse, no run). */
  handlesOnCard(message: string): boolean {
    const card = this.card(this.currentCardId);
    if (!card) return false;
    const re = new RegExp(`^\\s*on\\s+${message}\\b`, "im");
    return [card.script, this.background(card.background)?.script ?? "", this.stack.script].some((s) => re.test(s));
  }

  private parsed(o: ObjectRef): Script | undefined {
    const text = this.scriptOf(o);
    if (!text.trim()) return undefined;
    let r = this.cache.get(text);
    if (!r) {
      r = parseScript(text);
      if (this.cache.size > 500) this.cache.clear();
      this.cache.set(text, r);
    }
    if (!r.ok) {
      const e = r.errors[0]!;
      const he = new HyperTalkError(`The script of ${this.describe(o)} has a mistake, so it can't run. ${e.message}`, e.line, this.describe(o), "");
      he.ref = o;
      throw he;
    }
    return r.script;
  }

  findHandler(o: ObjectRef, name: string, kind: "on" | "function"): Handler | undefined {
    const s = this.parsed(o);
    const lname = name.toLowerCase();
    return s?.handlers.find((h) => h.kind === kind && h.name.toLowerCase() === lname);
  }

  /** Stop if the person asked, or a limit was hit. Called for every statement. */
  private async step(frame: Frame, line: number): Promise<void> {
    frame.line = line;
    if (this.stopFlag) throw new HyperTalkError("Stopped.", line, this.describe(frame.me), frame.handler, true);
    if (++this.statements > this.statementLimit) throw new HyperTalkError("This script ran too long, so I stopped it.", line, this.describe(frame.me), frame.handler, true);
    if (this.statements % 200 === 0) await this.host.tick();
  }

  // ---------- running messages ----------
  /** Start a Run: send a message and let handlers react. Returns true if any handler ran. */
  async run(msg: string, to: ObjectRef, args: string[] = []): Promise<boolean> {
    if (this.depth === 0) {
      this.statements = 0;
      this.stopFlag = false;
      this.startedAt = Date.now();
    }
    try {
      return await this.deliver(msg, to, args, to);
    } finally {
      if (this.depth === 0 && this.locked) {
        this.locked = 0;
        this.host.unlockScreen();
      }
    }
  }

  async deliver(msg: string, start: ObjectRef, args: string[], target: ObjectRef): Promise<boolean> {
    let found = false;
    for (const o of this.pathFrom(start)) {
      const h = this.findHandler(o, msg, "on");
      if (!h) continue;
      found = true;
      const f = await this.callHandler(h, o, args, target);
      if (f.ctl !== "pass") return true;
    }
    return found;
  }

  private async callHandler(h: Handler, owner: ObjectRef, args: string[], target: ObjectRef): Promise<Frame> {
    if (this.depth >= MAX_DEPTH) throw new HyperTalkError("Too much recursion.", h.line, this.describe(owner), h.name, true);
    const frame: Frame = { me: owner, target, handler: h.name, locals: new Map(), globalNames: new Set(), ctl: "", returnValue: "", line: h.line };
    h.params.forEach((p, i) => frame.locals.set(p.toLowerCase(), args[i] ?? ""));
    this.depth++;
    try {
      await this.execBlock(h.body, frame);
    } catch (e) {
      if (e instanceof HyperTalkError && !e.ref) {
        e.ref = owner;
        if (!e.objectName) {
          e.objectName = this.describe(owner);
          e.handlerName = h.name;
          if (!e.line) e.line = frame.line;
        }
      }
      throw e;
    } finally {
      this.depth--;
    }
    if (h.kind === "on" && frame.ctl === "return") this.result = frame.returnValue;
    return frame;
  }

  /** Run lines typed in the message box. */
  async runMessageBox(text: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const trimmed = text.trim();
    if (!trimmed) return { ok: true };
    const me: ObjectRef = { type: "card", id: this.currentCardId };
    const frame: Frame = { me, target: me, handler: "message box", locals: new Map(), globalNames: new Set(), ctl: "", returnValue: "", line: 1 };
    this.statements = 0;
    this.stopFlag = false;
    try {
      const st = parseStatements(trimmed);
      if (st.ok) {
        this.depth++;
        try {
          await this.execBlock(st.stmts, frame);
        } finally {
          this.depth--;
        }
        return { ok: true };
      }
      // A bare expression such as `2 + 2` shows its value.
      const e = parseExpression(trimmed);
      if (e) {
        const v = await this.evalExpr(e, frame);
        this.msgBox = v;
        this.host.messageBox(v);
        return { ok: true };
      }
      return { ok: false, error: st.errors[0]!.message };
    } catch (err) {
      if (err instanceof HyperTalkError) return { ok: false, error: err.message };
      throw err;
    }
  }

  // ---------- statements ----------
  async execBlock(stmts: Stmt[], frame: Frame): Promise<void> {
    for (const s of stmts) {
      await this.exec(s, frame);
      if (frame.ctl) return;
    }
  }

  private err(msg: string, frame: Frame, line?: number): HyperTalkError {
    return new HyperTalkError(msg, line ?? frame.line, this.describe(frame.me), frame.handler);
  }

  private async exec(s: Stmt, f: Frame): Promise<void> {
    await this.step(f, s.line);
    switch (s.k) {
      case "put": {
        const v = await this.evalExpr(s.value, f);
        if (!s.dest) {
          this.msgBox = v;
          this.host.messageBox(v);
        } else await this.putInto(s.dest, v, s.prep ?? "into", f);
        return;
      }
      case "get":
        f.locals.set("it", await this.evalExpr(s.e, f));
        return;
      case "set":
        return this.execSet(s, f);
      case "go":
        return this.execGo(s, f);
      case "find":
        return this.execFind(await this.evalExpr(s.text, f), f);
      case "showhide": {
        const o = await this.resolve(s.ref, f);
        const loc = o.type === "part" ? this.findPart(o.id) : undefined;
        if (!loc) throw this.err(`I can only show or hide buttons, fields and graphics, not ${this.describe(o)}.`, f);
        loc.part.visible = s.show;
        this.host.stackChanged();
        return;
      }
      case "answer": {
        const text = await this.evalExpr(s.text, f);
        const labels: string[] = [];
        for (const b of s.buttons) labels.push(await this.evalExpr(b, f));
        f.locals.set("it", await this.host.answer(text, labels.length ? labels : ["OK"]));
        return;
      }
      case "ask": {
        const q = await this.evalExpr(s.text, f);
        const d = s.dflt ? await this.evalExpr(s.dflt, f) : "";
        const r = await this.host.ask(q, d);
        f.locals.set("it", r ?? "");
        this.result = r === null ? "Cancel" : "";
        return;
      }
      case "beep": {
        const n = s.times ? this.num(await this.evalExpr(s.times, f), f) : 1;
        this.host.beep(Math.max(1, Math.min(10, Math.floor(n))));
        return;
      }
      case "play": {
        const name = (await this.evalExpr(s.sound, f)).toLowerCase();
        if (!SOUND_NAMES.includes(name)) throw this.err(`I don't have a sound called "${name}". The sounds are: ${SOUND_NAMES.join(", ")}.`, f);
        await this.host.play(name);
        return;
      }
      case "visual": {
        const { effect, speed } = parseEffectWords(s.words);
        this.pendingEffect = { effect, speed };
        this.host.visualEffect(effect, speed);
        return;
      }
      case "wait":
        return this.execWait(s, f);
      case "arith":
        return this.execArith(s, f);
      case "send": {
        const msg = await this.evalExpr(s.message, f);
        const to = await this.resolve(s.to, f);
        await this.deliver(msg, to, [], to);
        return;
      }
      case "pass":
        f.ctl = "pass";
        return;
      case "exit":
        f.ctl = s.what === "repeat" ? "exitRepeat" : "exitHandler";
        return;
      case "nextRepeat":
        f.ctl = "next";
        return;
      case "global":
        for (const n of s.names) {
          f.globalNames.add(n.toLowerCase());
          if (!this.globals.has(n.toLowerCase())) this.globals.set(n.toLowerCase(), "");
        }
        return;
      case "return":
        f.returnValue = s.e ? await this.evalExpr(s.e, f) : "";
        f.ctl = "return";
        return;
      case "lock":
        this.locked++;
        this.host.lockScreen();
        return;
      case "unlock":
        if (this.locked) {
          this.locked = 0;
          this.host.unlockScreen(s.effect);
        }
        return;
      case "delete": {
        const text = await this.readContainer(s.chunk.of, f, true);
        const { a, b } = await this.chunkRange(s.chunk.chunk, text, f);
        await this.putInto(s.chunk.of, deleteChunk(text, s.chunk.chunk.type, a, b, this.itemDelimiter), "into", f);
        return;
      }
      case "sort": {
        const text = await this.readContainer(s.container, f, true);
        await this.putInto(s.container, sortChunks(text, s.type, s.descending, s.numeric, this.itemDelimiter), "into", f);
        return;
      }
      case "push":
        this.pushed.push(this.currentCardId);
        if (this.pushed.length > 200) this.pushed.shift();
        return;
      case "pop": {
        const id = this.pushed.pop();
        // a card that was deleted since it was pushed is skipped, as HyperCard did
        if (id === undefined || !this.card(id)) {
          this.result = "No card was pushed.";
          return;
        }
        this.result = "";
        await this.gotoCard(id, f);
        return;
      }
      case "if": {
        const c = this.bool(await this.evalExpr(s.cond, f), f);
        if (c) await this.execBlock(s.then, f);
        else if (s.else) await this.execBlock(s.else, f);
        return;
      }
      case "repeat":
        return this.execRepeat(s, f);
      case "callCmd": {
        const args: string[] = [];
        for (const a of s.args) args.push(await this.evalExpr(a, f));
        const found = await this.deliver(s.name, f.me, args, f.target);
        if (!found) throw this.err(`I don't know how to \`${s.name}\`. There is no command or handler with that name.`, f, s.line);
        return;
      }
    }
  }

  // ---------- small helpers ----------
  num(v: string, f: Frame): number {
    const n = arithNum(v);
    if (n === undefined) throw this.err(`I can't do math with \`${v.length > 30 ? v.slice(0, 30) + "..." : v}\` because it isn't a number.`, f);
    return n;
  }
  bool(v: string, f: Frame): boolean {
    const b = asBool(v);
    if (b === undefined) throw this.err(`I expected true or false here, but found \`${v.length > 30 ? v.slice(0, 30) + "..." : v}\`.`, f);
    return b;
  }
  private checkLen(v: string, f: Frame): string {
    if (v.length > MAX_VALUE_CHARS) throw this.err(`That text is longer than ${MAX_VALUE_CHARS.toLocaleString("en-US")} characters, which is the most a value can hold.`, f);
    return v;
  }

  private async execWait(s: Extract<Stmt, { k: "wait" }>, f: Frame): Promise<void> {
    if (s.cond) {
      for (let i = 0; i < 100000; i++) {
        const c = this.bool(await this.evalExpr(s.cond.e, f), f);
        if (c === s.cond.until) return;
        await this.step(f, s.line);
        await this.host.wait(16);
      }
      throw this.err("This wait never ended, so I stopped it.", f, s.line);
    }
    const n = this.num(await this.evalExpr(s.amount!, f), f);
    const ms = s.unit === "seconds" ? n * 1000 : (n * 1000) / 60;
    await this.host.wait(Math.max(0, Math.min(ms, 60000)));
    if (this.stopFlag) throw new HyperTalkError("Stopped.", s.line, this.describe(f.me), f.handler, true);
  }

  private async execArith(s: Extract<Stmt, { k: "arith" }>, f: Frame): Promise<void> {
    const v = this.num(await this.evalExpr(s.value, f), f);
    const cur = this.num(await this.readContainer(s.dest, f), f);
    let r: number;
    switch (s.op) {
      case "add":
        r = cur + v;
        break;
      case "subtract":
        r = cur - v;
        break;
      case "multiply":
        r = cur * v;
        break;
      default:
        if (v === 0) throw this.err("I can't divide by zero.", f, s.line);
        r = cur / v;
    }
    await this.putInto(s.dest, fmtNum(r), "into", f);
  }

  private async execRepeat(s: Extract<Stmt, { k: "repeat" }>, f: Frame): Promise<void> {
    const form = s.form;
    const once = async (): Promise<boolean> => {
      await this.step(f, s.line);
      await this.execBlock(s.body, f);
      if (f.ctl === "next") f.ctl = "";
      if (f.ctl === "exitRepeat") {
        f.ctl = "";
        return false;
      }
      return f.ctl === "";
    };
    switch (form.t) {
      case "forever":
        while (await once());
        return;
      case "times": {
        const n = Math.floor(this.num(await this.evalExpr(form.n, f), f));
        for (let i = 0; i < n; i++) if (!(await once())) return;
        return;
      }
      case "while":
      case "until":
        for (;;) {
          const c = this.bool(await this.evalExpr(form.cond, f), f);
          if (c === (form.t === "until")) return;
          if (!(await once())) return;
        }
      case "with": {
        const a = this.num(await this.evalExpr(form.from, f), f);
        const b = this.num(await this.evalExpr(form.to, f), f);
        const key = form.v.toLowerCase();
        const step = form.down ? -1 : 1;
        for (let i = a; form.down ? i >= b : i <= b; i += step) {
          this.setVar(key, fmtNum(i), f);
          if (!(await once())) return;
        }
      }
    }
  }

  // ---------- variables ----------
  setVar(key: string, v: string, f: Frame): void {
    if (f.globalNames.has(key)) this.globals.set(key, v);
    else f.locals.set(key, v);
  }
  getVar(name: string, f: Frame): string {
    const key = name.toLowerCase();
    if (f.globalNames.has(key)) return this.globals.get(key) ?? "";
    const v = f.locals.get(key);
    if (v === undefined) {
      if (key === "it") return "";
      throw this.err(`The variable \`${name}\` has no value yet. Put something into it first, like \`put 0 into ${name}\`.`, f);
    }
    return v;
  }

  // ---------- card navigation ----------
  async gotoCard(id: number, f: Frame | null): Promise<void> {
    const target = this.card(id);
    if (!target || id === this.currentCardId) return;
    const old = this.currentCard;
    const mk = (type: "card" | "background", i: number): ObjectRef => ({ type, id: i });
    await this.deliver("closeCard", mk("card", old.id), [], mk("card", old.id));
    if (old.background !== target.background) await this.deliver("closeBackground", mk("background", old.background), [], mk("background", old.background));
    this.backStack.push(old.id);
    if (this.backStack.length > 200) this.backStack.shift();
    this.currentCardId = id;
    if (this.pendingEffect) this.host.visualEffect(this.pendingEffect.effect, this.pendingEffect.speed);
    this.pendingEffect = null;
    this.host.cardChanged(id);
    if (old.background !== target.background) await this.deliver("openBackground", mk("background", target.background), [], mk("background", target.background));
    await this.deliver("openCard", mk("card", id), [], mk("card", id));
    void f;
  }

  private async execGo(s: Extract<Stmt, { k: "go" }>, f: Frame): Promise<void> {
    const t = s.target;
    const cards = this.stack.cards;
    const idx = cards.findIndex((c) => c.id === this.currentCardId);
    let dest: number | undefined;
    if (t.how === "back") dest = this.backStack.pop() ?? undefined;
    else if (t.how === "pos") {
      dest = t.which === "next" ? cards[(idx + 1) % cards.length]!.id : t.which === "prev" ? cards[(idx - 1 + cards.length) % cards.length]!.id : t.which === "first" ? cards[0]!.id : cards[cards.length - 1]!.id;
    } else {
      const v = await this.evalExpr(t.value, f);
      if (t.by === "id") dest = cards.find((c) => String(c.id) === v.trim())?.id;
      else {
        const n = toNum(v);
        dest = n !== undefined ? cards[Math.floor(n) - 1]?.id : cards.find((c) => c.name.toLowerCase() === v.trim().toLowerCase())?.id;
      }
    }
    if (dest === undefined) {
      this.result = "No such card.";
      return;
    }
    this.result = "";
    const keepBack = t.how === "back" ? this.backStack.length : -1;
    await this.gotoCard(dest, f);
    if (keepBack >= 0) this.backStack.length = keepBack; // going back should not grow the history
  }

  // ---------- finding objects ----------
  async resolve(ref: ObjRef, f: Frame): Promise<ObjectRef> {
    if (ref.how === "me") return f.me;
    if (ref.how === "target") return f.target;
    if (ref.how === "this") {
      if (ref.kind === "card") return { type: "card", id: this.currentCardId };
      if (ref.kind === "background") return { type: "background", id: this.currentCard.background };
      return { type: "stack" };
    }
    if (ref.kind === "stack") return { type: "stack" };
    const val = ref.value ? await this.evalExpr(ref.value, f) : "";
    const label = ref.kind === "card" || ref.kind === "background" ? ref.kind : ref.kind;
    if (ref.kind === "card" || ref.kind === "background") {
      const list: { id: number; name: string }[] = ref.kind === "card" ? this.stack.cards : this.stack.backgrounds;
      const cur = ref.kind === "card" ? list.findIndex((c) => c.id === this.currentCardId) : list.findIndex((b) => b.id === this.currentCard.background);
      const pick = this.pick(list, cur, ref, val, f, label);
      return { type: ref.kind, id: pick.id };
    }
    const layers: ("card" | "background")[] = ref.layer ? [ref.layer] : ["card", "background"];
    for (const layer of layers) {
      const owner = layer === "card" ? this.currentCardId : this.currentCard.background;
      const list = this.partsOf(layer, owner).filter((p) => p.kind === ref.kind);
      const found = this.pickOrNull(list, -1, ref, val);
      if (found) return { type: "part", id: found.id, layer, owner };
    }
    const where = ref.layer === "background" ? "this background" : "this card";
    const what = ref.how === "name" ? `named "${val}"` : ref.how === "id" ? `with id ${val}` : ref.how === "ordinal" ? `(${ref.ordinal})` : `number ${val}`;
    throw this.err(`There is no ${ref.kind} ${what} on ${where}.`, f);
  }

  private pickOrNull<T extends { id: number; name: string }>(list: T[], cur: number, ref: ObjRef, val: string): T | undefined {
    if (ref.how === "id") return list.find((x) => String(x.id) === val.trim());
    if (ref.how === "ordinal") {
      const n = list.length;
      switch (ref.ordinal) {
        case "next":
          return list[(cur + 1) % n];
        case "prev":
          return list[(cur - 1 + n) % n];
        default: {
          const i = ordinalIndex(ref.ordinal!, n);
          return i === undefined ? undefined : list[i - 1];
        }
      }
    }
    const asNum = toNum(val);
    if (ref.how === "number" && asNum !== undefined) return list[Math.floor(asNum) - 1];
    return list.find((x) => x.name.toLowerCase() === val.trim().toLowerCase());
  }

  private pick<T extends { id: number; name: string }>(list: T[], cur: number, ref: ObjRef, val: string, f: Frame, label: string): T {
    const found = this.pickOrNull(list, cur, ref, val);
    if (found) return found;
    throw this.err(`There is no ${label} ${ref.how === "name" ? `named "${val}"` : ref.how === "id" ? `with id ${val}` : ref.how === "ordinal" ? `(${ref.ordinal})` : `number ${val}`}.`, f);
  }

  // ---------- fields and containers ----------
  fieldText(card: Card, loc: Located): string {
    const p = loc.part as Field;
    if (loc.layer === "card" || p.sharedText) return p.text;
    return card.fieldText[String(p.id)] ?? "";
  }

  setFieldText(loc: Located, text: string): void {
    const p = loc.part as Field;
    if (loc.layer === "card" || p.sharedText) p.text = text;
    else this.currentCard.fieldText[String(p.id)] = text;
    this.host.stackChanged();
  }

  private async fieldLoc(ref: ObjRef, f: Frame): Promise<Located> {
    const o = await this.resolve(ref, f);
    const loc = o.type === "part" ? this.findPart(o.id) : undefined;
    if (!loc || loc.part.kind !== "field") throw this.err(`${this.describe(o)} is not a field, so I can't use its text.`, f);
    return loc;
  }

  async readContainer(e: Expr, f: Frame, lenient = false): Promise<string> {
    if (lenient && e.k === "var") {
      const key = e.name.toLowerCase();
      return f.globalNames.has(key) ? (this.globals.get(key) ?? "") : (f.locals.get(key) ?? "");
    }
    return this.evalExpr(e, f);
  }

  async putInto(dest: Expr, value: string, mode: "into" | "before" | "after", f: Frame): Promise<void> {
    this.checkLen(value, f);
    if (dest.k === "chunk") {
      const text = await this.readContainer(dest.of, f, true);
      const { a, b } = await this.chunkRange(dest.chunk, text, f);
      await this.putInto(dest.of, this.checkLen(putChunk(text, dest.chunk.type, a, b, value, mode, this.itemDelimiter), f), "into", f);
      return;
    }
    const cur = mode === "into" ? "" : await this.readContainer(dest, f, true);
    const nv = this.checkLen(mode === "before" ? value + cur : mode === "after" ? cur + value : value, f);
    if (dest.k === "var") this.setVar(dest.name.toLowerCase(), nv, f);
    else if (dest.k === "msgbox") {
      this.msgBox = nv;
      this.host.messageBox(nv);
    } else if (dest.k === "obj") this.setFieldText(await this.fieldLoc(dest.ref, f), nv);
    else throw this.err("I can only put things into a variable, a field or the message box.", f);
  }

  private async chunkRange(c: import("./ast.js").ChunkSpec, text: string, f: Frame): Promise<{ a: number; b: number }> {
    let a: number;
    if (typeof c.from === "string") {
      const i = ordinalIndex(c.from, countChunks(text, c.type, this.itemDelimiter));
      if (i === undefined) throw this.err(`I don't understand "${c.from}" as a ${c.type} number.`, f);
      a = i;
    } else {
      const v = await this.evalExpr(c.from, f);
      const n = toNum(v);
      if (n === undefined) throw this.err(v.trim() === "" ? `The ${c.type} number is empty. Put a number into that variable first, for example \`put 1 into n\`, in the stack script's \`on openStack\`.` : `The ${c.type} number must be a number, but I got \`${v.slice(0, 30)}\`.`, f);
      a = n;
    }
    let b = a;
    if (c.to) {
      const v = await this.evalExpr(c.to, f);
      const n = toNum(v);
      if (n === undefined) throw this.err(v.trim() === "" ? `The ${c.type} number is empty. Put a number into that variable first, for example \`put 1 into n\`, in the stack script's \`on openStack\`.` : `The ${c.type} number must be a number, but I got \`${v.slice(0, 30)}\`.`, f);
      b = n;
    }
    return { a, b };
  }

  // ---------- find ----------
  private async execFind(text: string, f: Frame): Promise<void> {
    const needle = text.toLowerCase();
    const cards = this.stack.cards;
    const start = cards.findIndex((c) => c.id === this.currentCardId);
    const cont = this.lastFind && this.lastFind.text === needle && this.lastFind.cardId === this.currentCardId ? this.lastFind : null;
    for (let k = 0; needle && k <= cards.length; k++) {
      const card = cards[(start + k) % cards.length]!;
      const fields: Located[] = [...card.parts.filter((p) => p.kind === "field").map((p) => ({ part: p, layer: "card" as const, owner: card.id })), ...(this.background(card.background)?.parts.filter((p) => p.kind === "field").map((p) => ({ part: p, layer: "background" as const, owner: card.background })) ?? [])];
      let skipping = k === 0 && cont !== null;
      for (const loc of fields) {
        let from = 0;
        if (skipping) {
          if (loc.part.id !== cont!.partId) continue;
          skipping = false;
          from = cont!.end;
        }
        const at = this.fieldText(card, loc).toLowerCase().indexOf(needle, from);
        if (at < 0) continue;
        await this.gotoCard(card.id, f);
        this.lastFind = { text: needle, cardId: card.id, partId: loc.part.id, end: at + needle.length };
        this.result = "";
        this.host.showFind({ cardId: card.id, partId: loc.part.id, start: at, end: at + needle.length });
        return;
      }
    }
    this.lastFind = null;
    this.result = "not found";
    this.host.showFind(null);
  }

  // ---------- properties ----------
  private objProps(o: ObjectRef): { name: string; id: number; number: number; script: string } {
    const part = o.type === "part" ? this.findPart(o.id) : undefined;
    switch (o.type) {
      case "stack":
        return { name: this.stack.name, id: 0, number: 1, script: this.stack.script };
      case "card": {
        const c = this.card(o.id);
        return { name: c?.name ?? "", id: o.id, number: this.stack.cards.findIndex((x) => x.id === o.id) + 1, script: c?.script ?? "" };
      }
      case "background": {
        const b = this.background(o.id);
        return { name: b?.name ?? "", id: o.id, number: this.stack.backgrounds.findIndex((x) => x.id === o.id) + 1, script: b?.script ?? "" };
      }
      default: {
        const p = part?.part;
        const list = part ? this.partsOf(part.layer, part.owner) : [];
        return { name: p?.name ?? "", id: o.id, number: p ? list.findIndex((x) => x.id === p.id) + 1 : 0, script: p?.script ?? "" };
      }
    }
  }

  getProp(o: ObjectRef, prop: string, f: Frame): string {
    const base = this.objProps(o);
    if (prop === "name") return this.describe(o);
    if (prop === "shortname") return base.name;
    if (prop === "id") return String(base.id);
    if (prop === "number") return String(base.number);
    if (prop === "script") return base.script;
    const loc = o.type === "part" ? this.findPart(o.id) : undefined;
    const p = loc?.part;
    if (!p) throw this.err(`${this.describe(o)} has no property called \`${prop}\`.`, f);
    const b = p as Button;
    const fl = p as Field;
    switch (prop) {
      case "visible": return fmtBool(p.visible);
      case "enabled": return fmtBool(p.kind === "button" ? b.enabled : true);
      case "hilite": case "highlight": return fmtBool(p.kind === "button" && b.hilite);
      case "autohilite": return fmtBool(p.kind === "button" && b.autoHilite);
      case "showname": return fmtBool(p.kind === "button" && b.showName);
      case "icon": return p.kind === "button" ? b.icon : "";
      case "family": return String(p.kind === "button" ? b.family : 0);
      case "locktext": return fmtBool(p.kind === "field" && fl.lockText);
      case "sharedtext": return fmtBool(p.kind === "field" && fl.sharedText);
      case "style": return "style" in p ? p.style : "";
      case "textfont": return p.textFont;
      case "textsize": return String(p.textSize);
      case "textstyle": return p.textStyle;
      case "left": return String(p.rect.x);
      case "top": return String(p.rect.y);
      case "width": return String(p.rect.w);
      case "height": return String(p.rect.h);
      case "loc": case "location": return `${p.rect.x + Math.floor(p.rect.w / 2)},${p.rect.y + Math.floor(p.rect.h / 2)}`;
      case "rect": case "rectangle": return `${p.rect.x},${p.rect.y},${p.rect.x + p.rect.w},${p.rect.y + p.rect.h}`;
    }
    throw this.err(`${this.describe(o)} has no property called \`${prop}\`.`, f);
  }

  setProp(o: ObjectRef, prop: string, v: string, f: Frame): void {
    if (prop === "name") {
      const target = o.type === "stack" ? this.stack : o.type === "card" ? this.card(o.id) : o.type === "background" ? this.background(o.id) : this.findPart(o.id)?.part;
      if (target) target.name = v;
      this.host.stackChanged();
      return;
    }
    const loc = o.type === "part" ? this.findPart(o.id) : undefined;
    const p = loc?.part;
    if (!p) throw this.err(`I can't set \`${prop}\` of ${this.describe(o)}.`, f);
    const b = p as Button;
    const fl = p as Field;
    const isBtn = p.kind === "button";
    const isFld = p.kind === "field";
    const n = () => Math.round(this.num(v, f));
    switch (prop) {
      case "visible": p.visible = this.bool(v, f); break;
      case "enabled": if (isBtn) b.enabled = this.bool(v, f); break;
      case "hilite": case "highlight": if (isBtn) b.hilite = this.bool(v, f); break;
      case "autohilite": if (isBtn) b.autoHilite = this.bool(v, f); break;
      case "showname": if (isBtn) b.showName = this.bool(v, f); break;
      case "icon": {
        const name = v.trim().toLowerCase();
        if (name !== "" && !ICON_NAMES.includes(name)) throw this.err(`I don't have an icon called "${v}". The icons are: ${ICON_NAMES.join(", ")}.`, f);
        if (isBtn) b.icon = name;
        break;
      }
      case "family": if (isBtn) b.family = n(); break;
      case "locktext": if (isFld) fl.lockText = this.bool(v, f); break;
      case "textsize": p.textSize = Math.max(6, Math.min(48, n())); break;
      case "textstyle": p.textStyle = v; break;
      case "left": p.rect.x = n(); break;
      case "top": p.rect.y = n(); break;
      case "width": p.rect.w = Math.max(1, n()); break;
      case "height": p.rect.h = Math.max(1, n()); break;
      case "loc": case "location": {
        const [x, y] = v.split(",").map((t) => Number(t.trim()));
        if (x === undefined || y === undefined || Number.isNaN(x) || Number.isNaN(y)) throw this.err("A location looks like `100,50`.", f);
        p.rect.x = Math.round(x - p.rect.w / 2);
        p.rect.y = Math.round(y - p.rect.h / 2);
        break;
      }
      case "rect": case "rectangle": {
        const nums = v.split(",").map((t) => Number(t.trim()));
        if (nums.length !== 4 || nums.some((x) => Number.isNaN(x)) || nums[2]! <= nums[0]! || nums[3]! <= nums[1]!) throw this.err("A rectangle looks like `10,10,90,40`: left, top, right, bottom.", f);
        const [l, t, r, b] = nums.map(Math.round) as [number, number, number, number];
        p.rect = { x: l, y: t, w: r - l, h: b - t };
        break;
      }
      default:
        throw this.err(`I can't set \`${prop}\` of ${this.describe(o)}.`, f);
    }
    this.host.stackChanged();
  }

  private async execSet(s: Extract<Stmt, { k: "set" }>, f: Frame): Promise<void> {
    const v = await this.evalExpr(s.value, f);
    if (!s.of) {
      if (s.prop === "itemdelimiter") {
        if (v.length !== 1) throw this.err("The item delimiter must be exactly one character.", f, s.line);
        this.itemDelimiter = v;
        return;
      }
      throw this.err(`I don't know a property called \`${s.prop}\`. Try \`set the ${s.prop} of me to ...\`.`, f, s.line);
    }
    this.setProp(await this.resolve(s.of, f), s.prop, v, f);
  }

  // ---------- expressions ----------
  async evalExpr(e: Expr, f: Frame): Promise<string> {
    switch (e.k) {
      case "str":
      case "num":
        return e.v;
      case "var":
        return this.getVar(e.name, f);
      case "const":
        return CONSTS[e.name] ?? "";
      case "msgbox":
        return this.msgBox;
      case "un": {
        const v = await this.evalExpr(e.e, f);
        return e.op === "not" ? fmtBool(!this.bool(v, f)) : fmtNum(-this.num(v, f));
      }
      case "bin":
        return this.evalBin(e, f);
      case "call": {
        const args: string[] = [];
        for (const a of e.args) args.push(await this.evalExpr(a, f));
        return this.callFunction(e.name, args, f, e.line);
      }
      case "fn": {
        if (e.arg) return this.callFunction(e.name, [await this.evalExpr(e.arg, f)], f, e.line);
        return this.zeroArgFn(e.name, f);
      }
      case "prop": {
        if (e.of) return this.getProp(await this.resolve(e.of, f), e.name, f);
        if (e.name === "itemdelimiter") return this.itemDelimiter;
        throw this.err(`I don't know a property called \`${e.name}\`. Try \`the ${e.name} of me\`.`, f, e.line);
      }
      case "count":
        return String(countChunks(await this.evalExpr(e.of, f), e.type, this.itemDelimiter));
      case "countObj": {
        if (e.kind === "cards") return String(this.stack.cards.length);
        if (e.kind === "background") return String(this.stack.backgrounds.length);
        const layer = e.what.startsWith("bg") || e.what.startsWith("background") ? "background" : "card";
        const parts = layer === "card" ? this.currentCard.parts : this.currentBackground.parts;
        return String(parts.filter((p) => p.kind === e.kind).length);
      }
      case "thereIs": {
        let found = true;
        try {
          await this.resolve(e.ref, f);
        } catch (err) {
          if (!(err instanceof HyperTalkError)) throw err;
          found = false;
        }
        return fmtBool(e.negate ? !found : found);
      }
      case "chunk": {
        const text = await this.evalExpr(e.of, f);
        const { a, b } = await this.chunkRange(e.chunk, text, f);
        return getChunk(text, e.chunk.type, a, b, this.itemDelimiter);
      }
      case "obj": {
        const o = await this.resolve(e.ref, f);
        const loc = o.type === "part" ? this.findPart(o.id) : undefined;
        if (loc && loc.part.kind === "field") return this.fieldText(this.currentCard, loc);
        return this.describe(o);
      }
    }
  }

  private async evalBin(e: Extract<Expr, { k: "bin" }>, f: Frame): Promise<string> {
    if (e.op === "and" || e.op === "or") {
      const l = this.bool(await this.evalExpr(e.l, f), f);
      if (e.op === "and" && !l) return "false";
      if (e.op === "or" && l) return "true";
      return fmtBool(this.bool(await this.evalExpr(e.r, f), f));
    }
    const l = await this.evalExpr(e.l, f);
    const r = await this.evalExpr(e.r, f);
    switch (e.op) {
      case "&": return this.checkLen(l + r, f);
      case "&&": return this.checkLen(l + " " + r, f);
      case "=": return fmtBool(compareValues(l, r) === 0);
      case "<>": return fmtBool(compareValues(l, r) !== 0);
      case "<": return fmtBool(compareValues(l, r) < 0);
      case ">": return fmtBool(compareValues(l, r) > 0);
      case "<=": return fmtBool(compareValues(l, r) <= 0);
      case ">=": return fmtBool(compareValues(l, r) >= 0);
      case "contains": return fmtBool(l.toLowerCase().includes(r.toLowerCase()));
      case "in": return fmtBool(r.toLowerCase().includes(l.toLowerCase()));
      case "notin": return fmtBool(!r.toLowerCase().includes(l.toLowerCase()));
      case "within":
      case "notwithin": {
        const pt = l.split(",").map((s) => Number(s.trim()));
        const rc = r.split(",").map((s) => Number(s.trim()));
        if (pt.length !== 2 || pt.some((n) => Number.isNaN(n))) throw this.err(`A point looks like \`100,50\`, but I got \`${l.slice(0, 30)}\`.`, f);
        if (rc.length !== 4 || rc.some((n) => Number.isNaN(n))) throw this.err(`A rectangle looks like \`10,10,90,40\` (left, top, right, bottom), but I got \`${r.slice(0, 30)}\`.`, f);
        const inside = pt[0]! >= rc[0]! && pt[0]! < rc[2]! && pt[1]! >= rc[1]! && pt[1]! < rc[3]!;
        return fmtBool(e.op === "within" ? inside : !inside);
      }
    }
    const a = this.num(l, f);
    const b = this.num(r, f);
    switch (e.op) {
      case "+": return fmtNum(a + b);
      case "-": return fmtNum(a - b);
      case "*": return fmtNum(a * b);
      case "^": return fmtNum(Math.pow(a, b));
      case "/":
      case "div":
      case "mod":
        if (b === 0) throw this.err("I can't divide by zero.", f, e.line);
        return fmtNum(e.op === "/" ? a / b : e.op === "div" ? Math.trunc(a / b) : a % b);
    }
    throw this.err(`I don't know the operator \`${e.op}\`.`, f, e.line);
  }

  private zeroArgFn(name: string, f: Frame): string {
    const now = new Date();
    switch (name) {
      case "date": return `${now.getMonth() + 1}/${now.getDate()}/${String(now.getFullYear()).slice(-2)}`;
      case "time": return now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
      case "seconds": case "secs": return String(Math.floor(now.getTime() / 1000));
      case "ticks": return String(Math.floor(((Date.now() - this.startedAt) * 60) / 1000));
      case "result": return this.result;
      case "target": return this.describe(f.target);
      case "itemdelimiter": return this.itemDelimiter;
      case "mouseh": return String(Math.round(this.host.pointer().mouse.x));
      case "mousev": return String(Math.round(this.host.pointer().mouse.y));
      case "mouseloc": { const p = this.host.pointer().mouse; return `${Math.round(p.x)},${Math.round(p.y)}`; }
      case "clickh": return String(Math.round(this.host.pointer().click.x));
      case "clickv": return String(Math.round(this.host.pointer().click.y));
      case "clickloc": { const p = this.host.pointer().click; return `${Math.round(p.x)},${Math.round(p.y)}`; }
      case "mouse": return this.host.pointer().down ? "down" : "up";
    }
    throw this.err(`I don't know \`the ${name}\`.`, f);
  }

  private async callFunction(name: string, args: string[], f: Frame, line: number): Promise<string> {
    for (const o of this.pathFrom(f.me)) {
      const h = this.findHandler(o, name, "function");
      if (h) return (await this.callHandler(h, o, args, f.target)).returnValue;
    }
    try {
      const r = callBuiltin(name, args);
      if (r !== undefined) return r;
    } catch (err) {
      if (err instanceof HyperTalkError) {
        err.line = err.line || line;
        throw err;
      }
      throw err;
    }
    throw this.err(`I don't know a function called \`${name}\`. Check the spelling, or write a \`function ${name}\` handler.`, f, line);
  }
}

const CONSTS: Record<string, string> = {
  true: "true", false: "false", empty: "", pi: "3.14159265358979", return: "\n", space: " ", tab: "\t", comma: ",", quote: '"', cr: "\n", lf: "\n", linefeed: "\n", colon: ":",
};

const EFFECTS = ["dissolve", "wipe left", "wipe right", "wipe up", "wipe down", "scroll left", "scroll right", "scroll up", "scroll down", "barn door open", "barn door close", "iris open", "iris close", "checkerboard", "venetian blinds", "zoom open", "zoom close", "plain"];
const SPEEDS = ["very fast", "very slow", "fast", "slow"];

export function parseEffectWords(words: string): { effect: string; speed: string } {
  let w = words.trim();
  let speed = "";
  for (const s of SPEEDS) {
    if (w.endsWith(" " + s) || w === s) {
      speed = s;
      w = w.slice(0, w.length - s.length).trim();
      break;
    }
  }
  const effect = EFFECTS.find((e) => w === e || w.startsWith(e + " ")) ?? (w === "" ? "plain" : w);
  return { effect, speed };
}

export { EFFECTS, SPEEDS };
