// The Workspace holds everything the screen shows: the open stack, the runner, windows and history.

import { useSyncExternalStore } from "react";
import type { Host, FindMatch } from "../interpreter/host";
import { HyperTalkError } from "../interpreter/values";
import { Runner } from "../interpreter/runner";
import { allocId, type Card, type ObjectRef, type Part, type Stack, makeButton, makeField, makeGraphic } from "../model/types";
import type { ChangeResult } from "../ai/changes";
import { Library, type StackMeta } from "./storage";
import { playSound } from "./sound";

export type Mode = "browse" | "author";
export type Tool = "select" | "button" | "field" | "graphic";

export interface ScriptErrorInfo {
  message: string;
  objectName: string;
  handlerName: string;
  line: number;
  ref?: ObjectRef;
}

export type DialogState =
  | { kind: "answer"; text: string; buttons: string[]; resolve: (s: string) => void }
  | { kind: "ask"; question: string; dflt: string; resolve: (s: string | null) => void }
  | { kind: "error"; error: ScriptErrorInfo }
  | { kind: "alert"; title: string; text: string }
  | { kind: "confirm"; text: string; ok: string; onOk: () => void };

export interface Panels {
  script: { ref: ObjectRef; line?: number } | null;
  msgbox: boolean;
  library: boolean;
  reference: { query: string } | null;
  info: number | null;
  cards: boolean;
  ai: "create" | "change" | null;
  judge: boolean;
  stats: boolean;
  picture: boolean;
  changes: ChangeResult | null;
  /** the "Share a play link" window */
  share: boolean;
  /** the "Explain this script" / "Fix it" window */
  help: ScriptHelpRequest | null;
}

export interface ScriptHelpRequest {
  kind: "explain" | "fix";
  ref: ObjectRef;
  /** the script as it is now (the editor's text, saved or not) */
  script: string;
  /** fix: what went wrong, in the words the person saw */
  problem: string;
}

const yieldNow = (): Promise<void> =>
  new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => resolve();
    ch.port2.postMessage(0);
  });

class BrowserHost implements Host {
  constructor(private ws: Workspace) {}
  tick(): Promise<void> {
    return yieldNow();
  }
  answer(text: string, buttons: string[]): Promise<string> {
    return new Promise((resolve) => this.ws.openDialog({ kind: "answer", text, buttons, resolve }, () => resolve(buttons[0] ?? "OK")));
  }
  ask(question: string, dflt: string): Promise<string | null> {
    return new Promise((resolve) => this.ws.openDialog({ kind: "ask", question, dflt, resolve }, () => resolve(null)));
  }
  beep(times: number): void {
    if (!this.ws.settings.sound) return;
    for (let i = 0; i < times; i++) setTimeout(() => void playSound("beep"), i * 180);
  }
  async play(sound: string): Promise<void> {
    if (!this.ws.settings.sound) return;
    this.ws.flash("sound", sound, 1200);
    await playSound(sound);
  }
  wait(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const cancels = this.ws.cancels;
      const done = () => {
        clearTimeout(t);
        cancels.delete(done);
        resolve();
      };
      const t = setTimeout(done, ms);
      cancels.add(done);
    });
  }  visualEffect(effect: string, speed: string): void {
    this.ws.pendingFx = { effect, speed };
  }
  lockScreen(): void {
    this.ws.locked = true;
  }
  unlockScreen(effect?: string): void {
    this.ws.locked = false;
    if (effect) this.ws.pendingFx = { effect: effect.replace(/^visual effect /, "").trim(), speed: "" };
    this.ws.applyEffect();
    this.ws.emit();
  }
  cardChanged(cardId: number): void {
    this.ws.cardId = cardId;
    this.ws.findMatch = null;
    if (!this.ws.locked) this.ws.applyEffect();
    this.ws.cardAnnouncement = "";
    const s = this.ws.stack;
    const i = s ? s.cards.findIndex((c) => c.id === cardId) : -1;
    if (s && i >= 0) this.ws.flash("card", `${s.cards[i]!.name || `Card ${i + 1}`}, ${i + 1} of ${s.cards.length}`, 1600);
    this.ws.emit();
  }
  showFind(match: FindMatch | null): void {
    this.ws.findMatch = match;
    this.ws.flash("find", match ? "Found it" : "Not found", 1800);
    if (match) setTimeout(() => {
      if (this.ws.findMatch === match) {
        this.ws.findMatch = null;
        this.ws.emit();
      }
    }, 4000);
    this.ws.emit();
  }
  messageBox(text: string): void {
    this.ws.msgText = text;
    this.ws.panels.msgbox = true;
    this.ws.emit();
  }
  stackChanged(): void {
    this.ws.dirty();
  }
}

/** A short message for the status capsule. It goes away by itself. */
export interface Notice {
  kind: "card" | "find" | "sound" | "mode" | "undo" | "error" | "saved" | "info";
  text: string;
  id: number;
}

export class Workspace {
  /** true inside an exported file: no saving, no editing, no AI */
  player = false;
  version = 0;
  private listeners = new Set<() => void>();
  library = new Library();
  libraryList: StackMeta[] = [];
  stackId: string | null = null;
  stack: Stack | null = null;
  runner: Runner | null = null;
  cardId = 0;
  mode: Mode = "browse";
  tool: Tool = "select";
  selection: number | null = null;
  bgEditing = false;
  showScripts = false;
  panels: Panels = { script: null, msgbox: false, library: false, reference: null, info: null, cards: false, ai: null, judge: false, stats: false, picture: false, changes: null, share: false, help: null };
  dialog: DialogState | null = null;
  msgText = "";
  findMatch: FindMatch | null = null;
  fx: { effect: string; speed: string; key: number } | null = null;
  pendingFx: { effect: string; speed: string } | null = null;
  locked = false;
  busy = false;
  saved: "saved" | "saving" | "unsaved-memory" = "saved";
  changedParts = new Set<number>();
  cardAnnouncement = "";
  /** What the status capsule is showing for a moment (Requirement 35). */
  notice: Notice | null = null;
  /** The current step of an AI request, or empty when no AI request is running. */
  aiStage = "";
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private noticeId = 0;
  settings = { effects: true, sound: true };
  cancels = new Set<() => void>();
  private running = 0;
  private busyTimer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private past: string[] = [];
  private future: string[] = [];
  private dialogCancel: (() => void) | null = null;
  private fxCounter = 0;

  constructor() {
    this.libraryList = this.library.list();
    try {
      const s = JSON.parse(localStorage.getItem("stackyard:settings") ?? "{}");
      this.settings = { effects: s.effects !== false, sound: s.sound !== false };
    } catch {
      /* defaults */
    }
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) this.settings.effects = false;
    if (typeof window !== "undefined") window.addEventListener("pagehide", () => this.saveNow());
  }

  // ---- subscription ----
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getSnapshot = () => this.version;
  emit(): void {
    if (this.locked) return;
    this.version++;
    this.listeners.forEach((l) => l());
  }

  get card(): Card | undefined {
    return this.stack?.cards.find((c) => c.id === this.cardId) ?? this.stack?.cards[0];
  }

  setSettings(p: Partial<{ effects: boolean; sound: boolean }>): void {
    this.settings = { ...this.settings, ...p };
    try {
      localStorage.setItem("stackyard:settings", JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
    this.emit();
  }

  applyEffect(): void {
    const p = this.pendingFx;
    this.pendingFx = null;
    this.fx = p && this.settings.effects && p.effect !== "plain" ? { ...p, key: ++this.fxCounter } : null;
  }

  /** Show a short message in the status capsule for ms milliseconds. */
  flash(kind: Notice["kind"], text: string, ms = 2200): void {
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    const notice = { kind, text: text.slice(0, 120), id: ++this.noticeId };
    this.notice = notice;
    this.noticeTimer = setTimeout(() => {
      if (this.notice === notice) {
        this.notice = null;
        this.emit();
      }
    }, ms);
    this.emit();
  }

  setAiStage(stage: string): void {
    this.aiStage = stage;
    this.emit();
  }

  // ---- dialogs ----
  openDialog(d: DialogState, onCancel?: () => void): void {
    this.dialog = d;
    this.dialogCancel = onCancel ?? null;
    this.emit();
  }
  closeDialog(): void {
    this.dialog = null;
    this.dialogCancel = null;
    this.emit();
  }
  alert(title: string, text: string): void {
    this.openDialog({ kind: "alert", title, text });
  }
  confirm(text: string, ok: string, onOk: () => void): void {
    this.openDialog({ kind: "confirm", text, ok, onOk });
  }

  /** Ctrl+Period: stop whatever is running. */
  stop(): void {
    this.runner?.requestStop();
    const c = [...this.cancels];
    this.cancels.clear();
    c.forEach((f) => f());
    if (this.dialog && this.dialogCancel) {
      const cb = this.dialogCancel;
      this.dialog = null;
      this.dialogCancel = null;
      cb();
    }
    this.emit();
  }

  // ---- running scripts ----
  async send(msg: string, to: ObjectRef, args: string[] = []): Promise<void> {
    if (!this.runner) return;
    this.beginRun();
    try {
      await this.runner.run(msg, to, args);
    } catch (e) {
      if (e instanceof HyperTalkError) {
        if (!(e.stopped && e.message === "Stopped.")) this.showError(e);
      } else throw e;
    } finally {
      this.endRun();
    }
  }

  /** A Run is starting. After 500 ms the capsule shows that it is busy, with Stop (Requirement 8.9). */
  private beginRun(): void {
    this.running++;
    if (this.running === 1) this.busyTimer = setTimeout(() => ((this.busy = true), this.emit()), 500);
  }

  private endRun(): void {
    this.running--;
    if (this.running === 0) {
      if (this.busyTimer) clearTimeout(this.busyTimer);
      this.busy = false;
      this.locked = false;
    }
    this.emit();
  }

  showError(e: HyperTalkError): void {
    this.flash("error", "A script stopped", 2600);
    this.openDialog({ kind: "error", error: { message: e.message, objectName: e.objectName, handlerName: e.handlerName, line: e.line, ref: e.ref } });
  }

  async runLine(text: string): Promise<void> {
    if (!this.runner) return;
    this.beginRun();
    try {
      const r = await this.runner.runMessageBox(text);
      if (!r.ok) {
        this.msgText = r.error;
        this.panels.msgbox = true;
      }
    } catch (e) {
      if (e instanceof HyperTalkError && !(e.stopped && e.message === "Stopped.")) this.msgText = e.message;
      else if (!(e instanceof HyperTalkError)) throw e;
    } finally {
      this.endRun();
    }
  }

  // ---- opening stacks ----
  /** Open a stack object. `id` is its library id; pass null to save it as a new library entry. */
  async openStack(stack: Stack, id: string | null, cardId?: number): Promise<void> {
    if (this.stack) this.saveNow();
    this.stackId = id ?? this.library.newId();
    this.stack = stack;
    this.runner = new Runner(stack, new BrowserHost(this), cardId && stack.cards.some((c) => c.id === cardId) ? cardId : stack.cards[0]!.id);
    this.cardId = this.runner.currentCardId;
    this.past = [];
    this.future = [];
    this.selection = null;
    this.bgEditing = false;
    this.changedParts.clear();
    this.mode = "browse";
    this.tool = "select";
    this.panels.script = null;
    this.panels.info = null;
    this.saveNow();
    this.emit();
    await this.send("openStack", { type: "stack" });
    await this.send("openBackground", { type: "background", id: this.card!.background });
    await this.send("openCard", { type: "card", id: this.cardId });
  }

  openFromLibrary(id: string): void {
    const r = this.library.load(id);
    if (!r.ok) return this.alert("Can't open that stack", r.error);
    const last = this.library.getLast();
    void this.openStack(r.stack, id, last?.id === id ? last.cardId : undefined);
  }

  removeFromLibrary(id: string): void {
    this.library.remove(id);
    this.libraryList = this.library.list();
    if (id === this.stackId) {
      this.stack = null;
      this.runner = null;
      this.stackId = null;
    }
    this.emit();
  }

  /** Start the app: reopen the last stack, if there is one (Requirement 10.6). */
  start(): void {
    const last = this.library.getLast();
    // a first visit shows the first screen, which has its own sample tiles
    if (last && this.library.list().some((m) => m.id === last.id)) this.openFromLibrary(last.id);
    this.emit();
  }

  // ---- saving ----
  dirty(): void {
    if (this.player) return this.emit();
    this.saved = "saving";
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 800);
    this.emit();
  }

  saveNow(): void {
    if (this.player) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.stack || !this.stackId) return;
    const ok = this.library.save(this.stackId, this.stack);
    this.library.setLast(this.stackId, this.cardId);
    this.libraryList = this.library.list();
    this.saved = ok ? "saved" : "unsaved-memory";
    this.emit();
  }

  // ---- undo and redo (authoring actions only) ----
  private snapshot(): string {
    return JSON.stringify({ s: this.stack, c: this.cardId });
  }

  /** Run an authoring change as one undoable step. */
  edit(change: (s: Stack) => void, opts: { keepRedo?: boolean } = {}): void {
    if (!this.stack || !this.runner || this.player) return;
    this.past.push(this.snapshot());
    if (this.past.length > 50) this.past.shift();
    if (!opts.keepRedo) this.future = [];
    change(this.stack);
    this.runner.stack = this.stack;
    this.dirty();
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }

  private restore(snap: string): void {
    const { s, c } = JSON.parse(snap) as { s: Stack; c: number };
    this.stack = s;
    this.runner!.stack = s;
    this.runner!.currentCardId = s.cards.some((x) => x.id === c) ? c : s.cards[0]!.id;
    this.cardId = this.runner!.currentCardId;
    if (this.selection !== null && !this.findPart(this.selection)) this.selection = null;
    this.dirty();
  }

  undo(): void {
    const prev = this.past.pop();
    if (prev === undefined || !this.stack) return;
    this.future.push(this.snapshot());
    this.restore(prev);
    this.flash("undo", "Undone", 1400);
  }
  redo(): void {
    const next = this.future.pop();
    if (next === undefined || !this.stack) return;
    this.past.push(this.snapshot());
    this.restore(next);
    this.flash("undo", "Redone", 1400);
  }

  // ---- parts ----
  findPart(id: number): Part | undefined {
    return this.runner?.findPart(id)?.part;
  }

  get editingLayer(): "card" | "background" {
    return this.bgEditing ? "background" : "card";
  }

  addPart(kind: "button" | "field" | "graphic", x: number, y: number): number | null {
    if (!this.stack || !this.card) return null;
    let newId = 0;
    this.edit((s) => {
      const id = allocId(s);
      newId = id;
      const rect = kind === "button" ? { x, y, w: 90, h: 26 } : kind === "field" ? { x, y, w: 140, h: 50 } : { x, y, w: 80, h: 50 };
      const part: Part = kind === "button" ? makeButton(id, `Button ${id}`, rect) : kind === "field" ? { ...makeField(id, `Field ${id}`, rect), lockText: false } : makeGraphic(id, "rect", rect);
      const holder = this.bgEditing ? s.backgrounds.find((b) => b.id === this.card!.background)! : s.cards.find((c) => c.id === this.card!.id)!;
      holder.parts.push(part);
    });
    this.selection = newId;
    this.tool = "select";
    return newId;
  }

  updatePart(id: number, patch: Record<string, unknown>): void {
    this.edit(() => {
      const p = this.findPart(id);
      if (p) Object.assign(p, patch);
    });
  }

  deletePart(id: number): void {
    this.edit((s) => {
      for (const h of [...s.cards, ...s.backgrounds]) h.parts = h.parts.filter((p) => p.id !== id);
    });
    if (this.selection === id) this.selection = null;
    this.emit();
  }

  duplicatePart(id: number): void {
    const p = this.findPart(id);
    if (!p) return;
    let newId = 0;
    this.edit((s) => {
      const copy = structuredClone(p);
      copy.id = newId = allocId(s);
      copy.rect = { ...copy.rect, x: copy.rect.x + 12, y: copy.rect.y + 12 };
      const holder = [...s.cards, ...s.backgrounds].find((h) => h.parts.some((x) => x.id === id))!;
      holder.parts.push(copy);
    });
    this.selection = newId;
    this.emit();
  }

  movePartLayer(id: number, dir: "front" | "back" | "forward" | "backward"): void {
    this.edit((s) => {
      const holder = [...s.cards, ...s.backgrounds].find((h) => h.parts.some((x) => x.id === id));
      if (!holder) return;
      const i = holder.parts.findIndex((x) => x.id === id);
      const [p] = holder.parts.splice(i, 1);
      const j = dir === "front" ? holder.parts.length : dir === "back" ? 0 : dir === "forward" ? Math.min(i + 1, holder.parts.length) : Math.max(i - 1, 0);
      holder.parts.splice(j, 0, p!);
    });
  }

  // ---- cards ----
  goToCard(id: number): void {
    if (!this.runner || id === this.cardId) return;
    void this.runner.gotoCard(id, null).then(() => this.emit());
  }
  async goRelative(which: "next" | "prev" | "first" | "last"): Promise<void> {
    if (!this.stack || !this.runner) return;
    const cards = this.stack.cards;
    const i = cards.findIndex((c) => c.id === this.cardId);
    const dest = which === "next" ? cards[(i + 1) % cards.length]! : which === "prev" ? cards[(i - 1 + cards.length) % cards.length]! : which === "first" ? cards[0]! : cards[cards.length - 1]!;
    this.running++;
    try {
      await this.runner.gotoCard(dest.id, null);
    } catch (e) {
      if (e instanceof HyperTalkError) this.showError(e);
      else throw e;
    } finally {
      this.running--;
      this.emit();
    }
  }

  addCard(newBackground: boolean): void {
    if (!this.stack || !this.card) return;
    let newId = 0;
    this.edit((s) => {
      let bg = this.card!.background;
      if (newBackground) {
        bg = allocId(s);
        s.backgrounds.push({ id: bg, name: "", script: "", parts: [] });
      }
      newId = allocId(s);
      const at = s.cards.findIndex((c) => c.id === this.cardId);
      s.cards.splice(at + 1, 0, { id: newId, name: "", script: "", background: bg, parts: [], fieldText: {} });
    });
    this.runner!.currentCardId = this.cardId = newId;
    this.emit();
  }

  duplicateCard(id: number): void {
    let newId = 0;
    this.edit((s) => {
      const i = s.cards.findIndex((c) => c.id === id);
      if (i < 0) return;
      const copy = structuredClone(s.cards[i]!);
      copy.id = newId = allocId(s);
      for (const p of copy.parts) p.id = allocId(s);
      copy.name = copy.name ? copy.name + " copy" : "";
      s.cards.splice(i + 1, 0, copy);
    });
    if (newId) this.runner!.currentCardId = this.cardId = newId;
    this.emit();
  }

  deleteCard(id: number): string | null {
    if (!this.stack) return null;
    if (this.stack.cards.length <= 1) return "A stack needs at least one card, so I can't delete this one.";
    this.edit((s) => {
      s.cards = s.cards.filter((c) => c.id !== id);
      const used = new Set(s.cards.map((c) => c.background));
      s.backgrounds = s.backgrounds.filter((b) => used.has(b.id));
    });
    if (this.cardId === id) this.runner!.currentCardId = this.cardId = this.stack.cards[0]!.id;
    this.emit();
    return null;
  }

  moveCard(id: number, delta: number): void {
    this.edit((s) => {
      const i = s.cards.findIndex((c) => c.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= s.cards.length) return;
      const [c] = s.cards.splice(i, 1);
      s.cards.splice(j, 0, c!);
    });
  }

  renameCard(id: number, name: string): void {
    this.edit((s) => {
      const c = s.cards.find((x) => x.id === id);
      if (c) c.name = name.slice(0, 100);
    });
  }

  /** Save a script from the editor (Requirement 15.9). */
  saveScript(ref: ObjectRef, text: string): void {
    this.edit((s) => {
      if (ref.type === "stack") s.script = text;
      else if (ref.type === "card") {
        const c = s.cards.find((x) => x.id === ref.id);
        if (c) c.script = text;
      } else if (ref.type === "background") {
        const b = s.backgrounds.find((x) => x.id === ref.id);
        if (b) b.script = text;
      } else {
        const p = this.findPart(ref.id);
        if (p) p.script = text;
      }
    });
  }

  /** Text typed by a person into an unlocked field. Not an authoring action, so no undo step. */
  typeInField(partId: number, text: string): void {
    const loc = this.runner?.findPart(partId);
    if (loc) this.runner!.setFieldText(loc, text);
  }
}

export const ws = new Workspace();

export function useWorkspace(): Workspace {
  useSyncExternalStore(ws.subscribe, ws.getSnapshot);
  return ws;
}
