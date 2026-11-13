// The browser tab: its title, its icon and the colour of the browser's own toolbar follow what you are doing.
//  - title: "Night Kitchen · card 1 of 3 · Stackyard", "Reading Night Kitchen… · Stackyard", "Burning a disc · 42%"
//  - icon: while a disc is read or burned, the tab icon becomes a small disc that turns, so you can see the work
//    going on from another tab; when a burn finishes while you are away, the title says so until you come back
//  - theme colour: cream on the website and in a stack, the dark desk on the desk, black on the loading screen
// Everything is drawn here; nothing is fetched.

const BRAND = "Stackyard";
export const tabTitle = (...parts: string[]) => [...parts.filter(Boolean), BRAND].join(" · ");

export function setTitle(t: string): void {
  if (document.title !== t) document.title = t;
}

/** The page's own address as its canonical link, so search engines don't treat /about and /stackyard as copies of the home page. */
export function setCanonical(path: string): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const href = `${location.origin}${path}`;
  if (link && link.href !== href) link.href = href;
}
export function setThemeColor(c: string): void {
  let m = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!m) {
    m = document.createElement("meta");
    m.name = "theme-color";
    document.head.append(m);
  }
  if (m.content !== c) m.content = c;
}

// ---- the turning disc in the tab ----
let timer: ReturnType<typeof setInterval> | null = null;
let owners = 0;
let saved: { el: HTMLLinkElement; href: string }[] | null = null;

function icons(): HTMLLinkElement[] {
  return [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];
}

/** A 32 px disc: silver data side, a dark burned band, the hole, and a bright sector that turns with `a`. */
function discFrame(a: number, ring: string): string {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const sheen = g.createConicGradient(a, 16, 16);
  sheen.addColorStop(0, "#f4f1ea");
  sheen.addColorStop(0.12, "#ffffff");
  sheen.addColorStop(0.2, "#b9b4ab");
  sheen.addColorStop(0.5, "#d8d3c9");
  sheen.addColorStop(0.62, "#ffffff");
  sheen.addColorStop(0.7, "#aaa59c");
  sheen.addColorStop(1, "#f4f1ea");
  g.fillStyle = sheen;
  g.beginPath();
  g.arc(16, 16, 15, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = ring;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(16, 16, 10.5, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "#1e1914";
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(16, 16, 15, 0, Math.PI * 2);
  g.stroke();
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.arc(16, 16, 3.4, 0, Math.PI * 2);
  g.fill();
  return c.toDataURL("image/png");
}

/** Turn the tab icon into a spinning disc until the returned function is called. Nested calls share one spinner. */
export function busyTab(ring = "#f2832e"): () => void {
  owners++;
  if (owners === 1 && typeof document !== "undefined") {
    const els = icons();
    saved = els.map((el) => ({ el, href: el.href }));
    let a = 0;
    // a few frames a second is plenty for a tab icon, and costs nothing
    const frames = Array.from({ length: 8 }, (_, i) => discFrame((i / 8) * Math.PI * 2, ring));
    const draw = () => {
      const f = frames[a++ % frames.length]!;
      for (const el of icons()) el.href = f;
    };
    draw();
    timer = setInterval(draw, 140);
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    owners = Math.max(0, owners - 1);
    if (owners === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      for (const s of saved ?? []) s.el.href = s.href;
      saved = null;
    }
  };
}

/** While the tab is in the background, show `note` as its title (a finished burn); coming back restores it. */
export function noteWhileAway(note: string): void {
  if (!document.hidden) return;
  const before = document.title;
  setTitle(note);
  const back = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", back);
    if (document.title === note) setTitle(before);
  };
  document.addEventListener("visibilitychange", back);
}
