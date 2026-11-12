// The Workspace holds everything the screen shows: the open stack, the runner, windows and history.

import { useSyncExternalStore } from "react";
import type { Host, FindMatch, Pointer } from "../interpreter/host";
import { HyperTalkError } from "../interpreter/values";
import { Runner } from "../interpreter/runner";
import { allocId, type Card, type ObjectRef, type Part, type Stack, makeButton, makeField, makeGraphic, newStack } from "../model/types";
import type { ChangeResult } from "../ai/changes";
import { tourStack } from "../samples/tour";
import { Library, type StackMeta } from "./storage";
import { playSound, uiSound } from "./sound";
import { music } from "./music";

export type Mode = "browse" | "author";

/** What the loading screen prints on the spinning disc: the same label the disc wears on the desk. */
export interface LoadingLabel {
  kind: "pressed" | "burned" | "marker" | "blank";
  name: string;
  note?: string;
  stack?: Stack;
  tint?: string;
  photo?: "white" | "silver" | "gold" | "blue";
}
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
  pointer(): Pointer {
    return this.ws.pointer;
  }
  answer(text: string, buttons: string[]): Promise<string> {
    this.ws.track({ kind: "answer", text });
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
    if (!this.ws.locked) this.ws.lockFrom = this.ws.cardId;
    this.ws.locked = true;
  }
  unlockScreen(effect?: string): void {
    this.ws.locked = false;
    if (effect) this.ws.pendingFx = { effect: effect.replace(/^visual effect /, "").trim(), speed: "" };
    this.ws.applyEffect(this.ws.lockFrom);
    this.ws.emit();
  }
  cardChanged(cardId: number): void {
    const from = this.ws.cardId;
    this.ws.cardId = cardId;
    this.ws.findMatch = null;
    this.ws.lens = null;
    this.ws.dropStaleSelection();
    this.ws.track({ kind: "card", id: cardId, effect: this.ws.pendingFx?.effect ?? "" });
    if (!this.ws.locked) this.ws.applyEffect(from);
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

/** Things that happened, for listeners such as the tour. Nothing here leaves the browser. */
export type WsEvent =
  | { kind: "message"; msg: string; to: ObjectRef }
  | { kind: "answer"; text: string }
  | { kind: "card"; id: number; effect: string }
  | { kind: "scriptOpened"; ref: ObjectRef }
  | { kind: "scriptSaved"; ref: ObjectRef; text: string }
  | { kind: "partAdded"; id: number }
  | { kind: "ai" }
  | { kind: "export" };

/** A short message for the status capsule. It goes away by itself. */
export interface Notice {
  kind: "card" | "find" | "sound" | "mode" | "undo" | "error" | "saved" | "built" | "info";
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
  /** The script panel beside the card is on screen and wide enough to edit in, so scripts are edited there and not in a window. */
  editorDocked = false;
  private lastEdit: { key: string; at: number } | null = null;
  panels: Panels = { script: null, msgbox: false, library: false, reference: null, info: null, cards: false, ai: null, judge: false, stats: false, picture: false, changes: null, share: false, help: null };
  dialog: DialogState | null = null;
  msgText = "";
  findMatch: FindMatch | null = null;
  fx: { effect: string; speed: string; key: number; from: number } | null = null;
  lockFrom = 0;
  /** The part whose script the script lens shows. */
  lens: ObjectRef | null = null;
  /** Where the pointer is over the card, in card pixels, for the mouseLoc and clickLoc functions (CardView keeps it). */
  pointer: Pointer = { mouse: { x: 0, y: 0 }, click: { x: 0, y: 0 }, down: false };
  /** true while the guided tour is open */
  tourActive = false;
  /** true while Pip's walkthrough of the desk and the stack screen is open (Welcome.tsx) */
  welcome = false;
  /** Text to start the AI window with (from a suggestion on the home page). */
  aiDraft = "";
  /** The AI window should start building as soon as it opens (the home page's Build it button). */
  aiAutostart = false;
  /**
   * The loading screen after a disc goes in (DiscLoader.tsx): which disc is spinning, and a number so a cancelled
   * load can be told apart from the next one. It lives here because the desk is gone by the time the stack opens.
   */
  loading: { id: number; label: LoadingLabel; at: number } | null = null;
  private loadId = 0;
  beginLoading(label: LoadingLabel): number {
    this.loading = { id: ++this.loadId, label, at: performance.now() };
    this.emit();
    return this.loadId;
  }
  endLoading(id?: number): void {
    if (!this.loading || (id !== undefined && this.loading.id !== id)) return;
    this.loading = null;
    this.emit();
  }
  /** Goes up each time something asks for the desk's "Burn a new disc" box, so it can take the draft and get focus. */
  composeAsk = 0;
  /** A sample stack that nobody has changed yet: it is not saved to Your stacks until it is edited or typed in. */
  pristine = false;
  /**
   * Discs: every stack on the desktop is a disc, and a disc is put in the drive to open it. Keys are "s:<sample key>",
   * "y:<library id>" or "blank". `mountedDisc` is the one in the drive now, `ejectedDisc` the one the desktop should
   * slide back out when you come home, and `freshDisc` a disc the AI just burned, waiting to be played.
   */
  mountedDisc: string | null = null;
  ejectedDisc: string | null = null;
  freshDisc: string | null = null;
  private pendingDisc: string | null = null;
  private eventListeners = new Set<(e: WsEvent) => void>();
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
    // Sound off silences the music too
    if (p.sound === false && music.state.playing) music.pause();
    try {
      localStorage.setItem("stackyard:settings", JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
    this.emit();
  }

  /** Start the visual effect a script asked for. `from` is the card being left, drawn underneath. */
  applyEffect(from?: number): void {
    const p = this.pendingFx;
    this.pendingFx = null;
    this.fx = p && this.settings.effects && p.effect !== "plain" && from !== undefined && from !== this.cardId ? { ...p, key: ++this.fxCounter, from } : null;
  }

  // ---- what other parts of the app listen to (the tour checks its tasks with these) ----
  on(fn: (e: WsEvent) => void): () => void {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  }
  track(e: WsEvent): void {
    this.eventListeners.forEach((f) => f(e));
  }

  /** Show a part's script in the script lens. */
  lensOn(ref: ObjectRef | null): void {
    if (JSON.stringify(ref) === JSON.stringify(this.lens)) return;
    this.lens = ref;
    this.emit();
  }

  /** After the card changes, keep the selection only if the part is still on screen (a shared background part is). */
  dropStaleSelection(): void {
    if (this.selection === null) return;
    const at = this.runner?.findPart(this.selection);
    const bg = this.card?.background;
    const onScreen = !!at && (at.layer === "card" ? at.owner === this.cardId : at.owner === bg);
    if (!onScreen) {
      this.selection = null;
      this.lens = null;
    }
  }

  /** Select a part while authoring, and show its script in the script panel beside the card (or the card's, with null). */
  select(id: number | null): void {
    this.selection = id;
    const at = id === null ? undefined : this.runner?.findPart(id);
    this.lens = at ? { type: "part", id: at.part.id, layer: at.layer, owner: at.owner } : null;
    this.emit();
  }

  /** Close the open stack and go back to the home screen. */
  goHome(): void {
    if (this.stack) this.saveNow();
    // the disc's music ends with the disc: it fades as the disc comes out (music.ts)
    if (this.stack) music.release();
    // the disc comes back out of the drive: a stack that is now saved comes out as one of your discs
    if (this.stack) this.ejectedDisc = this.stackId && !this.pristine && this.libraryList.some((m) => m.id === this.stackId) ? `y:${this.stackId}` : this.mountedDisc;
    this.mountedDisc = null;
    this.stop();
    this.stack = null;
    this.runner = null;
    this.stackId = null;
    this.mode = "browse";
    this.selection = null;
    this.lens = null;
    this.tourActive = false;
    this.fx = null;
    for (const k of ["script", "info", "help", "changes", "reference"] as const) (this.panels as unknown as Record<string, null>)[k] = null;
    for (const k of ["msgbox", "library", "cards", "picture", "share"] as const) this.panels[k] = false;
    try {
      localStorage.removeItem("stackyard:last");
    } catch {
      /* ignore */
    }
    this.emit();
  }

  /** Open the guided tour (a stack of its own) with the tour coach beside it. */
  async startTour(): Promise<void> {
    await this.openSample(tourStack());
    this.tourActive = true;
    this.emit();
  }

  /** Open the AI window, optionally with a description already filled in. */
  openAi(mode: "create" | "change", draft = "", autostart = false): void {
    this.aiDraft = draft;
    this.aiAutostart = autostart;
    // a new stack is always burned on the desk, in the drive: one place to make one, not a second window
    // (the guided tour keeps its own AI window, so asking for one there doesn't end the tour)
    if (mode === "create" && !this.tourActive) {
      this.panels.ai = null;
      this.composeAsk++;
      if (this.stack) this.goHome();
    } else this.panels.ai = mode;
    this.track({ kind: "ai" });
    this.emit();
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
    this.track({ kind: "message", msg, to });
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

  /**
   * One idle message to the current card (HyperCard sent it all the time while nothing else ran). Skipped while a
   * script runs or a dialog is open, and not tracked, since it comes ten times a second.
   */
  async idle(): Promise<void> {
    if (!this.runner || this.running > 0 || this.dialog || this.mode !== "browse" || !this.runner.handlesOnCard("idle")) return;
    this.running++;
    try {
      await this.runner.run("idle", { type: "card", id: this.cardId }, []);
    } catch (e) {
      if (e instanceof HyperTalkError) {
        if (!(e.stopped && e.message === "Stopped.")) this.showError(e);
      } else throw e;
    } finally {
      this.running--;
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
  async openStack(stack: Stack, id: string | null, cardId?: number, opts: { sample?: boolean } = {}): Promise<void> {
    if (this.stack) this.saveNow();
    this.mountedDisc = this.pendingDisc ?? (id ? `y:${id}` : null);
    this.pendingDisc = null;
    this.pristine = !!opts.sample && id === null;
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
    this.lens = null;
    this.fx = null;
    this.tourActive = false;
    this.saveNow();
    this.emit();
    await this.send("openStack", { type: "stack" });
    await this.send("openBackground", { type: "background", id: this.card!.background });
    await this.send("openCard", { type: "card", id: this.cardId });
  }

  /** The desktop calls this just before it opens the stack on a disc, so the drive knows which disc it holds. */
  willMount(key: string): void {
    if (this.freshDisc === key) this.freshDisc = null;
    this.pendingDisc = key;
  }
  /**
   * A stack the AI just made is burned onto a new disc: saved to Your stacks without opening it, so you put it in the
   * drive yourself. Returns false when it could not be kept.
   */
  burnDisc(stack: Stack): string | null {
    const id = this.library.newId();
    const ok = this.library.save(id, stack);
    this.libraryList = this.library.list();
    if (!this.libraryList.some((m) => m.id === id)) return null;
    if (!ok) this.saved = "unsaved-memory";
    if (this.stack) this.goHome();
    this.freshDisc = `y:${id}`;
    this.emit();
    return this.freshDisc;
  }

  /** A blank stack to build by hand: opens in Author mode and is saved to Your stacks once you change it. */
  async startBlank(): Promise<void> {
    await this.openSample(newStack("My first stack"));
    this.mode = "author";
    this.selection = null;
    this.emit();
  }

  /** Open a sample for looking at and playing. It is saved to Your stacks only once you change it. */
  openSample(stack: Stack): Promise<void> {
    return this.openStack(stack, null, undefined, { sample: true });
  }

  /** The first real change to a sample (typing, or an authoring edit) makes it one of Your stacks. */
  markEdited(): void {
    if (!this.pristine) return;
    this.pristine = false;
    this.dirty();
  }

  openFromLibrary(id: string): void {
    const r = this.library.load(id);
    if (!r.ok) return this.alert("Can't open that stack", r.error);
    const last = this.library.getLast();
    void this.openStack(r.stack, id, last?.id === id ? last.cardId : undefined);
  }

  /**
   * Delete a saved stack. It is kept aside first, so the toast can bring it back ("Undo") until the next delete or
   * the page closes. If it is the one open, the computer goes back to the desk first.
   */
  removeFromLibrary(id: string): void {
    const loaded = this.library.load(id);
    const meta = this.libraryList.find((m) => m.id === id);
    if (id === this.stackId) {
      this.goHome();
      this.ejectedDisc = null;
    }
    this.library.remove(id);
    this.libraryList = this.library.list();
    if (this.freshDisc === `y:${id}`) this.freshDisc = null;
    this.deleted = loaded.ok ? { id, stack: loaded.stack, name: meta?.name || loaded.stack.name } : null;
    if (this.settings.sound) uiSound("delete");
    this.flash("saved", `Deleted "${meta?.name || "the stack"}".`, 4000);
    this.emit();
  }
  /** The stack deleted last, kept so it can be put back. */
  deleted: { id: string; stack: Stack; name: string } | null = null;
  undoDelete(): void {
    const d = this.deleted;
    if (!d) return;
    this.deleted = null;
    this.library.save(d.id, d.stack);
    this.libraryList = this.library.list();
    this.freshDisc = `y:${d.id}`;
    this.flash("saved", `"${d.name}" is back.`, 2400);
    this.emit();
  }

  /** Start the app: reopen the last stack, if there is one (Requirement 10.6). */
  /** Open the computer. It picks up the last stack, unless you just came from the website (then it starts on the desktop). */
  start(opts: { reopen?: boolean } = {}): void {
    const last = this.library.getLast();
    if (opts.reopen !== false && last && this.library.list().some((m) => m.id === last.id)) this.openFromLibrary(last.id);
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
    if (!this.stack || !this.stackId || this.pristine) return;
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
  edit(change: (s: Stack) => void, opts: { keepRedo?: boolean; coalesce?: string } = {}): void {
    if (!this.stack || !this.runner || this.player) return;
    this.pristine = false;
    // a run of small edits of the same kind (typing in the script panel) is one undo step, not fifty
    const now = Date.now();
    const same = opts.coalesce !== undefined && this.lastEdit?.key === opts.coalesce && now - this.lastEdit.at < 5000 && this.past.length > 0;
    this.lastEdit = opts.coalesce === undefined ? null : { key: opts.coalesce, at: now };
    if (!same) {
      this.past.push(this.snapshot());
      if (this.past.length > 50) this.past.shift();
    }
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
    this.lastEdit = null;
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
    this.tool = "select";
    this.select(newId);
    this.track({ kind: "partAdded", id: newId });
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
    this.pendingFx = { effect: "dissolve", speed: "fast" };
    void this.runner.gotoCard(id, null).then(() => this.emit());
  }
  async goRelative(which: "next" | "prev" | "first" | "last"): Promise<void> {
    if (!this.stack || !this.runner) return;
    const cards = this.stack.cards;
    const i = cards.findIndex((c) => c.id === this.cardId);
    const dest = which === "next" ? cards[(i + 1) % cards.length]! : which === "prev" ? cards[(i - 1 + cards.length) % cards.length]! : which === "first" ? cards[0]! : cards[cards.length - 1]!;
    this.running++;
    try {
      // the same transition whether you click Next, press an arrow key or use the menu
      if (dest.id !== this.cardId) this.pendingFx = { effect: which === "next" ? "scroll left" : which === "prev" ? "scroll right" : "dissolve", speed: "fast" };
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
    this.dropStaleSelection();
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
    this.dropStaleSelection();
    this.emit();
  }

  deleteCard(id: number): string | null {
    if (!this.stack) return null;
    if (this.stack.cards.length <= 1) return "A stack needs at least one card, so this one can't be deleted.";
    this.edit((s) => {
      s.cards = s.cards.filter((c) => c.id !== id);
      const used = new Set(s.cards.map((c) => c.background));
      s.backgrounds = s.backgrounds.filter((b) => used.has(b.id));
    });
    if (this.cardId === id) this.runner!.currentCardId = this.cardId = this.stack.cards[0]!.id;
    this.dropStaleSelection();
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
  saveScript(ref: ObjectRef, text: string, coalesce?: string): void {
    this.track({ kind: "scriptSaved", ref, text });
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
    }, { coalesce });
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
