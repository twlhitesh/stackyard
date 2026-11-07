// Saves stacks in the browser. Falls back to memory when storage is full or blocked.

import { loadStackText, saveStackText } from "../model/schema";
import type { Stack } from "../model/types";

export interface StackMeta {
  id: string;
  name: string;
  updated: number;
}

const INDEX = "stackyard:index";
const LAST = "stackyard:last";
const KEY = (id: string) => `stackyard:stack:${id}`;

function store(): Storage | null {
  try {
    const s = window.localStorage;
    s.setItem("stackyard:test", "1");
    s.removeItem("stackyard:test");
    return s;
  } catch {
    return null;
  }
}

export class Library {
  private ls = store();
  private mem = new Map<string, string>();
  private memIndex: StackMeta[] = [];
  /** false after a save failed, so the UI can warn (Requirement 10.8) */
  persistent = this.ls !== null;

  list(): StackMeta[] {
    if (!this.ls) return [...this.memIndex];
    try {
      const raw = JSON.parse(this.ls.getItem(INDEX) ?? "[]");
      return Array.isArray(raw) ? raw.filter((m) => m && typeof m.id === "string") : [];
    } catch {
      return [];
    }
  }

  private writeIndex(list: StackMeta[]): boolean {
    this.memIndex = list;
    if (!this.ls) return false;
    try {
      this.ls.setItem(INDEX, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  newId(): string {
    return (globalThis.crypto?.randomUUID?.() ?? `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`).slice(0, 36);
  }

  /** Returns true when the stack reached browser storage. */
  save(id: string, stack: Stack): boolean {
    const text = saveStackText(stack);
    this.mem.set(id, text);
    const list = this.list().filter((m) => m.id !== id);
    list.unshift({ id, name: stack.name, updated: Date.now() });
    const indexOk = this.writeIndex(list);
    if (!this.ls) {
      this.persistent = false;
      return false;
    }
    try {
      this.ls.setItem(KEY(id), text);
      this.persistent = indexOk;
      return indexOk;
    } catch {
      this.persistent = false;
      return false;
    }
  }

  load(id: string): { ok: true; stack: Stack } | { ok: false; error: string } {
    const text = this.ls?.getItem(KEY(id)) ?? this.mem.get(id) ?? null;
    if (text === null) return { ok: false, error: "That stack is no longer in this browser." };
    return loadStackText(text);
  }

  remove(id: string): void {
    this.mem.delete(id);
    this.writeIndex(this.list().filter((m) => m.id !== id));
    try {
      this.ls?.removeItem(KEY(id));
    } catch {
      /* nothing to do */
    }
  }

  getLast(): { id: string; cardId: number } | null {
    try {
      const v = JSON.parse(this.ls?.getItem(LAST) ?? "null");
      return v && typeof v.id === "string" && typeof v.cardId === "number" ? v : null;
    } catch {
      return null;
    }
  }

  setLast(id: string, cardId: number): void {
    try {
      this.ls?.setItem(LAST, JSON.stringify({ id, cardId }));
    } catch {
      /* ignore */
    }
  }
}
