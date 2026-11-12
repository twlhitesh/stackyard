// The desktop: what you see in the computer when no stack is open. It is the desk itself, full screen: a disc drive
// at the top, your discs on the left, the examples on the right, and a paper insert to describe a new disc for the
// AI to burn. Every stack is a disc; put one in the drive to play it (see disc/DeskScene.tsx).

import { m } from "motion/react";
import { useEffect, useMemo } from "react";
import { welcomeSeen } from "./Welcome";
import { SAMPLES } from "../samples";
import { SAMPLE_INFO } from "../samples/info";
import type { Stack } from "../model/types";
import { TINT } from "./disc/Disc";
import { DeskScene, type DiscItem } from "./disc/DeskScene";
import { photoFor, stackPicture } from "./disc/DiscLabel";
import { navigate } from "./route";
import type { Workspace } from "./store";

const PLAIN_NAME: Record<string, string> = { tour: "Welcome tour", built: "How this was built" };
/** The most of your own discs the desk shows (the blank disc takes one place); the rest are in All your stacks. */
const MINE = 5;
const cards = (n: number) => `${n} card${n === 1 ? "" : "s"}`;

export function Desktop({ ws }: { ws: Workspace }) {
  const built = useMemo(() => Object.fromEntries(SAMPLES.map((s) => [s.key, s.build()])) as Record<string, Stack>, []);
  // the newest saved stacks, loaded once so their labels show their real pictures
  const mine = useMemo(
    () => ws.libraryList.slice(0, MINE).flatMap((meta) => {
      const r = ws.library.load(meta.id);
      return r.ok ? [{ meta, stack: r.stack }] : [];
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ws.libraryList],
  );
  const items = useMemo<DiscItem[]>(
    () => [
      ...mine.map(({ meta, stack }): DiscItem => {
        const key = `y:${meta.id}`;
        return {
          key,
          kind: stackPicture(stack) ? "burned" : "marker",
          name: meta.name || "Untitled",
          note: cards(stack.cards.length),
          stack,
          photo: photoFor(key),
          about: `${cards(stack.cards.length)}, last changed ${new Date(meta.updated).toLocaleDateString()}.`,
          group: "yours",
        };
      }),
      { key: "blank", kind: "blank", name: "Make your own", note: "blank disc", about: "Put it in to build a stack by hand: buttons, fields, shapes and your own scripts. No AI needed.", group: "yours" },
      ...SAMPLES.map((s): DiscItem => ({
        key: `s:${s.key}`,
        kind: "pressed",
        name: PLAIN_NAME[s.key] ?? s.name,
        note: `${SAMPLE_INFO[s.key]?.kind ?? "Example"} · ${cards(built[s.key]!.cards.length)}`,
        stack: built[s.key],
        tint: TINT[s.key],
        about: SAMPLE_INFO[s.key]?.pitch ?? s.blurb,
        group: "examples",
      })),
    ],
    [mine, built],
  );

  const open = (key: string) => {
    ws.willMount(key);
    if (key === "blank") return void ws.startBlank();
    if (key.startsWith("y:")) return ws.openFromLibrary(key.slice(2));
    const k = key.slice(2);
    if (k === "tour") return void ws.startTour();
    const s = SAMPLES.find((x) => x.key === k);
    if (s) void ws.openSample(s.build());
  };

  // there is no menu bar on the desk, so the few things it held that matter here live along the bottom
  // the first visit gets Pip's walkthrough (not when a link already asked for something specific); App shows it
  const startWelcome = () => ((ws.welcome = true), ws.emit());
  useEffect(() => {
    const asked = /[?&](open|tour|ai)=?/.test(location.search);
    if (welcomeSeen() || asked || ws.welcome) return;
    const t = window.setTimeout(startWelcome, 900); // after the desk has come in
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const links = (
    <>
      <button className="link" onClick={startWelcome}>Show me around</button>
      <button className="link" onClick={() => navigate("/")}>The website</button>
      <button className="link" onClick={() => ((ws.panels.judge = true), ws.emit())}>Access code</button>
      <button className="link" onClick={() => ((ws.panels.library = true), ws.emit())}>{ws.libraryList.length > MINE ? `All your stacks (${ws.libraryList.length})` : "Open a stack file"}</button>
      <button className="link" aria-pressed={ws.settings.sound} onClick={() => ws.setSettings({ sound: !ws.settings.sound })}>Sound {ws.settings.sound ? "on" : "off"}</button>
    </>
  );

  return (
    <m.main id="main" tabIndex={-1} className="ds-host" aria-label="The desk" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.32, ease: [0.2, 0, 0, 1] } }} exit={{ opacity: 0, transition: { duration: 0.3, ease: [0.4, 0, 1, 1] } }}>
      <h1 className="sr-only">Stackyard: the desk</h1>
      <DeskScene ws={ws} items={items} onOpen={open} links={links} />
    </m.main>
  );
}
