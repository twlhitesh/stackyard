// Every control answers with a sound, from one listener instead of a handler on each button. Used by the computer
// (App.tsx) and the website (Site.tsx).
// A control can name its sound with data-sound="next" (see UiSound in sound.ts), or "none" for silence. Otherwise:
// a switch or checkbox says on or off, something that opens a menu or panel says "open" and closing it "close",
// a pressed-state toggle says "tab", and anything else "tap".
// Two places stay out of it: the parts on a card (a stack's sounds belong to its author, in its scripts) and the
// discs on the desk (they have their own recorded sounds).

import { useEffect } from "react";
import { uiSound, type UiSound } from "./sound";

const CONTROL = 'button, a[href], summary, [role="menuitem"], [role="tab"], [role="option"], input[type="checkbox"], input[type="radio"], select';

/** Whether sound is on, read from the saved settings (the website has no workspace of its own). */
export function soundOnFromSettings(): boolean {
  try {
    return JSON.parse(localStorage.getItem("stackyard:settings") ?? "{}").sound !== false;
  } catch {
    return true;
  }
}

export function useUiSounds(enabled: () => boolean): void {
  useEffect(() => {
    // capture: the menu or panel has not changed yet, so aria-expanded says what the click is about to do
    // (a checkbox has already flipped by now, so on and off still come out the right way round)
    const onClick = (e: MouseEvent) => {
      if (!enabled()) return;
      const el = (e.target as Element | null)?.closest?.(CONTROL) as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;
      if (el.closest(".card-frame, .ds-disc")) return;
      const named = el.closest<HTMLElement>("[data-sound]")?.dataset.sound as UiSound | "none" | undefined;
      if (named === "none") return;
      let s: UiSound = named ?? "tap";
      if (!named) {
        const input = el as HTMLInputElement;
        if (input.type === "checkbox") s = input.checked ? "switchOn" : "switchOff";
        else if (el.getAttribute("aria-expanded") === "false" || (el.getAttribute("aria-haspopup") && el.getAttribute("aria-expanded") !== "true")) s = "open";
        else if (el.getAttribute("aria-expanded") === "true") s = "close";
        else if (el.getAttribute("role") === "tab" || el.getAttribute("aria-pressed") !== null) s = "tab";
      }
      uiSound(s);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [enabled]);
}
