import { useEffect } from "react";
import { AiWindows } from "./AiWindows";
import { CardOverview } from "./CardOverview";
import { CardView } from "./CardView";
import { Dialogs } from "./Dialogs";
import { InfoWindow } from "./InfoWindow";
import { MenuBar } from "./MenuBar";
import { PictureImport } from "./PictureImport";
import { ScriptEditor } from "./ScriptEditor";
import { useWorkspace, ws, type Tool } from "./store";
import { LibraryWindow, MessageBoxWindow, ReferenceWindow } from "./Windows";

function inTextInput(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

function Palette({ w }: { w: typeof ws }) {
  const tools: [Tool, string][] = [["select", "Select"], ["button", "Button"], ["field", "Field"], ["graphic", "Shape"]];
  return (
    <div className="palette" role="toolbar" aria-label="Author tools">
      <div className="win-title"><span>Tools</span></div>
      <div className="tools">
        {tools.map(([t, label]) => (
          <button key={t} aria-pressed={w.tool === t} onClick={() => ((w.tool = t), w.emit())}>{label}</button>
        ))}
      </div>
      <div className="tools">
        <button onClick={() => w.addCard(false)}>+ Card</button>
        <button onClick={() => ((w.bgEditing = !w.bgEditing), (w.selection = null), w.emit())} aria-pressed={w.bgEditing}>Bkgnd</button>
      </div>
      <div className="tools">
        <button onClick={() => ((w.panels.picture = true), w.emit())}>Picture</button>
        <button onClick={() => ((w.mode = "browse"), (w.selection = null), w.emit())}>Done</button>
      </div>
    </div>
  );
}

export function App() {
  const w = useWorkspace();

  useEffect(() => {
    ws.start();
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
  return (
    <>
      <MenuBar ws={w} />
      {w.stack && w.card ? (
        <CardView ws={w} />
      ) : (
        <div className="desktop">
          <div className="win welcome" style={{ position: "relative", padding: 24 }}>
            <h1 style={{ margin: "0 0 8px" }}>Stackyard</h1>
            <p>Stacks of cards that you can read, change and keep. Open a sample to begin.</p>
            <button className="push default" onClick={() => ((w.panels.library = true), w.emit())}>Open the stacks window</button>
          </div>
        </div>
      )}
      {w.mode === "author" && w.stack && <Palette w={w} />}
      {p.library && <LibraryWindow ws={w} />}
      {p.msgbox && w.stack && <MessageBoxWindow ws={w} />}
      {p.reference && <ReferenceWindow key={p.reference.query} ws={w} initial={p.reference.query} />}
      {p.script && w.stack && <ScriptEditor key={JSON.stringify(p.script)} ws={w} target={p.script} />}
      {p.info !== null && w.stack && <InfoWindow key={p.info} ws={w} id={p.info} />}
      {p.cards && w.stack && <CardOverview ws={w} />}
      {p.picture && w.stack && <PictureImport ws={w} />}
      <AiWindows ws={w} />
      <Dialogs ws={w} />
    </>
  );
}
