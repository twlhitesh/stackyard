import { AnimatePresence, m } from "motion/react";
import { useEffect } from "react";
import { AiWindows } from "./AiWindows";
import { CardOverview } from "./CardOverview";
import { Dialogs } from "./Dialogs";
import { Desktop } from "./Desktop";
import { Dock } from "./Dock";
import { DiscLoader } from "./disc/DiscLoader";
import { MusicPlayer } from "./MusicPlayer";
import { useUiSounds } from "./useUiSounds";
import { setThemeColor, setTitle, tabTitle } from "./tab";
import { StackScreen } from "./StackScreen";
import { TourCoach } from "./Tour";
import { Welcome } from "./Welcome";
import { InfoWindow } from "./InfoWindow";
import { MenuBar } from "./MenuBar";
import { PictureImport } from "./PictureImport";
import { PlayLinkWindow } from "./PlayLinkWindow";
import { ScriptEditor } from "./ScriptEditor";
import { ScriptHelpWindow } from "./ScriptHelpWindow";
import { SAMPLES } from "../samples";
import { useWorkspace, ws } from "./store";
import { LibraryWindow, MessageBoxWindow, ReferenceWindow } from "./Windows";

const soundOn = () => ws.settings.sound;

function inTextInput(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

export function App() {
  const w = useWorkspace();
  useUiSounds(soundOn);

  // arriving: pick up the last stack (or start on the desktop when you came from the website), then do what the link asked
  useEffect(() => {
    let fresh = false;
    try {
      fresh = sessionStorage.getItem("stackyard:fresh") === "1";
      sessionStorage.removeItem("stackyard:fresh");
    } catch {
      /* ignore */
    }
    const q = new URLSearchParams(location.search);
    const asked = q.has("open") || q.has("tour") || q.has("ai") || q.has("reference");
    ws.start({ reopen: !fresh && !asked });
    const open = q.get("open");
    const sample = open ? SAMPLES.find((s) => s.key === open) : undefined;
    if (sample) void ws.openSample(sample.build());
    else if (q.has("tour")) void ws.startTour();
    else if (q.has("ai")) {
      const idea = q.get("ai");
      ws.openAi("create", idea && idea !== "1" ? idea : "");
    } else if (q.has("reference")) {
      ws.panels.reference = { query: "" };
      ws.emit();
    }
    if (location.search) history.replaceState(null, "", location.pathname);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const typing = inTextInput(e.target);
      if (w.dialog) return;
      if (mod && e.key === ".") return e.preventDefault(), w.stop();
      if (e.key === "F1") return e.preventDefault(), ((w.panels.reference = { query: "" }), w.emit());
      if (mod && e.key.toLowerCase() === "m" && w.stack) return e.preventDefault(), ((w.panels.msgbox = !w.panels.msgbox), w.emit());
      if (mod && e.key.toLowerCase() === "o") return e.preventDefault(), ((w.panels.library = true), w.emit());
      if (mod && e.shiftKey && e.key.toLowerCase() === "e" && w.stack) return e.preventDefault(), ((w.mode = w.mode === "author" ? "browse" : "author"), (w.selection = null), w.emit());
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) return e.preventDefault(), w.undo();
      if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) return e.preventDefault(), w.redo();
      if (w.mode === "author" && w.selection !== null) {
        const p = w.findPart(w.selection);
        if (!p) return;
        if ((e.key === "Delete" || e.key === "Backspace") && !mod) return e.preventDefault(), w.deletePart(p.id);
        if (mod && e.key.toLowerCase() === "d") return e.preventDefault(), w.duplicatePart(p.id);
        if (e.key === "Enter") return e.preventDefault(), ((w.panels.info = p.id), w.emit());
        const step = e.shiftKey ? 8 : 1;
        const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const d = dir[e.key];
        if (d) {
          e.preventDefault();
          const r = { ...p.rect };
          if (e.altKey) ((r.w = Math.max(8, r.w + d[0] * step)), (r.h = Math.max(8, r.h + d[1] * step)));
          else ((r.x += d[0] * step), (r.y += d[1] * step));
          w.updatePart(p.id, { rect: r });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [w]);

  const p = w.panels;
  const inStack = !!(w.stack && w.card);

  // the tab says where you are (WCAG 2.4.2), and the browser's toolbar takes the colour of the screen (see tab.ts)
  const loadingName = w.loading?.label.name;
  useEffect(() => {
    const s = w.stack;
    if (loadingName) {
      setTitle(tabTitle(`Reading ${loadingName}…`));
      setThemeColor("#0c0a08");
    } else if (inStack && s) {
      setTitle(tabTitle(s.name, `card ${s.cards.findIndex((c) => c.id === w.cardId) + 1} of ${s.cards.length}`));
      setThemeColor("#fbf6ec");
    } else {
      // the desk sets its own title while a disc burns
      if (!document.title.startsWith("Burning")) setTitle(tabTitle("Your desk"));
      setThemeColor("#15110e");
    }
  }, [inStack, w.stack?.name, w.cardId, w.stack?.cards.length, loadingName]);
  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById("main")?.focus())}>Skip to the main content</a>
      {inStack && <MenuBar ws={w} />}
      {/* One continuous move, no blank beat: the desk dims while the stack rises out of the drive at the top of the
          screen, and going back the stack sinks into the drive while the desk comes up under it. */}
      <AnimatePresence initial={false}>
        {inStack ? (
          <m.div key="stack" className="screen" style={{ transformOrigin: "50% 8%" }} initial={{ opacity: 0, scale: 0.9, y: -18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92, y: -14, transition: { duration: 0.26, ease: [0.4, 0, 0.6, 1] } }} transition={{ type: "spring", bounce: 0.08, visualDuration: 0.48 }}>
            <StackScreen ws={w} left={w.tourActive ? <TourCoach ws={w} /> : undefined} />
          </m.div>
        ) : (
          <Desktop key="desk" ws={w} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {p.library && <LibraryWindow key="library" ws={w} />}
        {p.msgbox && w.stack && <MessageBoxWindow key="msgbox" ws={w} />}
        {p.reference && <ReferenceWindow key={`ref:${p.reference.query}`} ws={w} initial={p.reference.query} />}
        {p.script && w.stack && !w.editorDocked && <ScriptEditor key={`script:${JSON.stringify(p.script)}`} ws={w} target={p.script} />}
        {p.info !== null && w.stack && <InfoWindow key={`info:${p.info}`} ws={w} id={p.info} />}
        {p.cards && w.stack && <CardOverview key="cards" ws={w} />}
        {p.picture && w.stack && <PictureImport key="picture" ws={w} />}
        {p.share && w.stack && <PlayLinkWindow key="share" ws={w} />}
        {p.help && w.stack && w.runner && <ScriptHelpWindow key={`help:${p.help.kind}:${JSON.stringify(p.help.ref)}`} ws={w} req={p.help} />}
      </AnimatePresence>
      {inStack && <Dock ws={w} />}
      <AiWindows ws={w} />
      {/* Pip's walkthrough steps aside while a dialog is open or a disc is loading, and comes back where it was */}
      {w.welcome && <Welcome ws={w} hidden={!!w.dialog || !!loadingName} />}
      <Dialogs ws={w} />
      <DiscLoader ws={w} />
      <MusicPlayer />
    </>
  );
}