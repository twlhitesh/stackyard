// Two screens: "/" is the website, "/stackyard" is the computer. A tiny router on the History API, plus the
// state of the screen transition (the eyelids) so it can survive the switch between the two.

import { useSyncExternalStore } from "react";

export type Route = "/" | "/stackyard" | "/about";
// Every switch between the two screens is an iris: a circle grows out of the notch (or the portal), then fades off the new screen.
export type Curtain = "idle" | "close" | "open";

export const IRIS_MS = 640;
export interface Iris {
  x: number;
  y: number;
}
export const OPEN_MS = 560;

const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));

const toRoute = (path: string): Route => (path === "/stackyard" ? "/stackyard" : path === "/about" ? "/about" : "/");
const read = (): Route => toRoute(location.pathname.replace(/\/+$/, ""));
let route: Route = typeof location === "undefined" ? "/" : read();
let curtain: Curtain = "idle";
let iris: Iris | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    route = read();
    emit();
  });
}

export const useRoute = (): Route => useSyncExternalStore(subscribe, () => route);
export const useCurtain = (): Curtain => useSyncExternalStore(subscribe, () => curtain);
/** Where the screen opens from when the switch is an iris (a circle growing out of a point) instead of eyelids. */
export const useIris = (): Iris | null => useSyncExternalStore(subscribe, () => iris);

/** The middle of the notch: where the iris opens from unless something else (the portal) says otherwise. */
function notchCentre(): Iris {
  const r = document.querySelector(".notch-body")?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: 28 };
}

/** Start fetching the computer's code before anyone clicks, so the switch does not wait on the network. */
export function preloadApp(): void {
  void import("./App");
}

/**
 * Go to another screen. Between the website and the computer the screen closes like an eyelid and opens on the
 * other side. Opening the computer from the website skips "reopen the last stack": you arrive at the desktop.
 */
export function navigate(to: string, opts?: { iris?: Iris }): void {
  const path = (to.split("?")[0] ?? "/").replace(/\/+$/, "") || "/";
  const next: Route = toRoute(path);
  if (next === "/stackyard" && next !== route) {
    try {
      sessionStorage.setItem("stackyard:fresh", "1");
    } catch {
      /* private mode: the computer reopens the last stack, which is harmless */
    }
  }
  const apply = () => {
    history.pushState(null, "", to);
    route = read();
    emit();
  };
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (next === route || reduced) return apply();
  if (curtain !== "idle") return;
  iris = opts?.iris ?? notchCentre();
  curtain = "close";
  emit();
  setTimeout(() => {
    apply();
    curtain = "open";
    emit();
    setTimeout(() => {
      curtain = "idle";
      iris = null;
      emit();
    }, OPEN_MS);
  }, IRIS_MS);
}
