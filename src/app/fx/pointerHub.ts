// One pointer listener for the whole home page. Every effect that follows the pointer subscribes here instead of
// adding its own window listener, and gets the latest position once per frame, however many events arrived.

type Listener = (x: number, y: number) => void;

const subs = new Set<Listener>();
let x = -9999, y = -9999, queued = false;

function flush(): void {
  queued = false;
  subs.forEach((f) => f(x, y));
}
function onMove(e: PointerEvent): void {
  x = e.clientX;
  y = e.clientY;
  if (!queued) {
    queued = true;
    requestAnimationFrame(flush);
  }
}

export function onPointer(f: Listener): () => void {
  if (!subs.size) window.addEventListener("pointermove", onMove, { passive: true });
  subs.add(f);
  return () => {
    subs.delete(f);
    if (!subs.size) window.removeEventListener("pointermove", onMove);
  };
}