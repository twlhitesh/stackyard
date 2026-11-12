// One signal for "the first screen can start moving": fonts are loaded, the page is rendered, and the first frame is on screen.
// Entrance animations (the hand, the hero text) wait for it, so they play on a settled page instead of during loading.

let done!: () => void;
export const whenReady: Promise<void> = new Promise((r) => (done = r));

export function markReady(): void {
  document.documentElement.classList.add("ready");
  done();
}