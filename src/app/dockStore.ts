// What the dock knows about the windows that have been tucked away, and the helper every window uses to tuck
// itself in. A window that is minimized stays mounted (its state survives); it collapses toward the dock by
// scaling about the dock's own position, which reads like the classic genie without any distortion maths.

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

export interface DockEntry {
  id: string;
  title: string;
  /** which little picture the dock draws for it */
  glyph: "window" | "cards" | "script" | "stack";
  restore: () => void;
}

let entries: DockEntry[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));

export const dockEntries = {
  add(e: DockEntry) {
    entries = [...entries.filter((x) => x.id !== e.id), e];
    emit();
  },
  remove(id: string) {
    if (!entries.some((x) => x.id === id)) return;
    entries = entries.filter((x) => x.id !== id);
    emit();
  },
};
/** Titles of the windows that are minimized right now. */
export const minimizedTitles = (): string[] => entries.map((e) => e.title);
export const useDockEntries = (): DockEntry[] => useSyncExternalStore(subscribe, () => entries);

/** The dock only exists with a mouse and room to spare. Without it, windows cannot be minimized. */
export function canDock(): boolean {
  return typeof matchMedia === "function" && matchMedia("(min-width: 761px) and (pointer: fine)").matches;
}

/** Where minimized windows land: the end of the dock, or the bottom middle of the screen if there is no dock yet. */
export function dockPoint(): { x: number; y: number } {
  const end = document.querySelector<HTMLElement>("[data-dock-end]");
  if (end) {
    const r = end.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: innerWidth / 2, y: innerHeight - 40 };
}

/**
 * State and actions for a window that can be minimized. Attach `ref` to the element that collapses.
 * `origin` is the transform-origin to use while minimized: the dock's position in the element's own coordinates.
 */
export function useDockWindow(title: string, glyph: DockEntry["glyph"] = "window") {
  const id = useId();
  const ref = useRef<HTMLElement | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [origin, setOrigin] = useState<string | null>(null);
  const available = canDock();

  const restore = useCallback(() => {
    setMinimized(false);
    dockEntries.remove(id);
  }, [id]);

  const minimize = useCallback(() => {
    const el = ref.current;
    if (!el || !canDock()) return;
    const r = el.getBoundingClientRect();
    const p = dockPoint();
    setOrigin(`${Math.round(p.x - r.left)}px ${Math.round(p.y - r.top)}px`);
    setMinimized(true);
    dockEntries.add({ id, title, glyph, restore });
  }, [id, title, glyph, restore]);

  // a window that goes away takes its dock item with it
  useEffect(() => () => dockEntries.remove(id), [id]);

  return { ref, minimized, origin, minimize, restore, available, clearOrigin: () => setOrigin(null) };
}
