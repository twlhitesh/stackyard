// The screen for an open stack: the card list on the left, the card in the middle, its scripts on the right.

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { SAMPLES } from "../samples";
import { SAMPLE_INFO, stackStats, statsLine } from "../samples/info";
import type { ObjectRef } from "../model/types";
import { CardThumb, cardSig } from "./CardFace";
import { CardView } from "./CardView";
import { dockEntries, useDockWindow } from "./dockStore";
import { Lights } from "./Lights";
import { ScriptLens } from "./ScriptLens";
import type { Tool, Workspace } from "./store";

export function sampleKeyOf(name: string): string | undefined {
  const base = name.replace(/ copy$/, "");
  return SAMPLES.find((s) => s.name === base)?.key;
}

function Rail({ ws, bar }: { ws: Workspace; bar?: ReactNode }) {
  const stack = ws.stack!;
  const info = SAMPLE_INFO[sampleKeyOf(stack.name) ?? ""];
  const findPart = (name?: string): ObjectRef | null => {
    if (!name) return null;
    for (const c of stack.cards) {
      const p = c.parts.find((x) => x.name === name);
      if (p) return { type: "part", id: p.id, layer: "card", owner: c.id };
    }
    return null;
  };
  return (
    <nav className="rail" aria-label="Stack">
      {bar}
      <button className="rail-home" onClick={() => ws.goHome()}>
        <span aria-hidden="true">←</span> Home
      </button>
      <header className="rail-head">
        {info && <span className="eyebrow">{info.kind}</span>}
        <h1 className="rail-title">{stack.name}</h1>
        {info && <p className="rail-pitch">{info.pitch}</p>}
        <p className="rail-stats">{statsLine(stackStats(stack))}</p>
      </header>
      {info && info.tryThis.length > 0 && (
        <details className="rail-try">
          <summary>Things to try</summary>
          <ul>
            {info.tryThis.map((t, i) => {
              const ref = findPart(t.part);
              return (
                <li key={i}>
                  {t.text}
                  {ref && (
                    <button className="link" onClick={() => ws.lensOn(ref)}>
                      Show the script
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <section className="rail-cards" aria-label="Cards">
        <ol>
          {stack.cards.map((c, i) => (
            <li key={c.id}>
              <button className={`rail-card ${c.id === ws.cardId ? "on" : ""}`} aria-current={c.id === ws.cardId ? "page" : undefined} aria-label={`Card ${i + 1}: ${c.name || "no name"}`} onClick={() => ws.goToCard(c.id)}>
                <CardThumb stack={stack} card={c} width={88} sig={cardSig(stack, c)} />
                <span className="rail-card-name">
                  <span className="rail-card-num">{i + 1}</span>
                  {c.name || "Untitled card"}
                </span>
              </button>
            </li>
          ))}
        </ol>
        {ws.mode === "author" && (
          <button className="push wide" onClick={() => ws.addCard(false)}>
            + New card
          </button>
        )}
      </section>
    </nav>
  );
}

const TOOLS: [Tool, string, string][] = [
  ["select", "Select", "Select and move parts"],
  ["button", "Button", "Click the card to add a button"],
  ["field", "Field", "Click the card to add a text field"],
  ["graphic", "Shape", "Click the card to add a shape"],
];

/** What to do next, said in one sentence, from what is on screen right now. */
function authorHint(ws: Workspace): string {
  const card = ws.card;
  const bg = ws.stack?.backgrounds.find((b) => b.id === card?.background);
  const sel = ws.selection !== null ? ws.findPart(ws.selection) : undefined;
  if (ws.tool !== "select") return `${TOOLS.find((x) => x[0] === ws.tool)![2]}. It lands where you click.`;
  if (sel) return `${sel.kind === "graphic" ? "Shape" : sel.kind === "button" ? "Button" : "Field"} "${sel.name || sel.id}" is selected: its script is on the right. Drag to move, pull a corner to resize, press Delete to remove it.`;
  if (ws.bgEditing) return "You are editing the background: anything you add here shows on every card that shares it.";
  if (card && card.parts.length === 0 && (bg?.parts.length ?? 0) === 0 && !card.picture) return "This card is empty. Add a Button, a Field or a Picture, then click a part to give it a script.";
  return "Click any outlined part to select it and read its script. Double-click a part for its name and settings.";
}

function AuthorBar({ ws }: { ws: Workspace }) {
  const scriptOf = (ref: ObjectRef) => () => ((ws.panels.script = { ref }), ws.emit());
  const selected = ws.selection !== null;
  return (
    <div className="authorbar" role="toolbar" aria-label="Author tools">
      <div className="ab-group" role="group" aria-label="Add to the card">
        <span className="ab-label">Add</span>
        <div className="seg">
          {TOOLS.map(([t, label, hint]) => (
            <button key={t} title={hint} aria-pressed={ws.tool === t} onClick={() => ((ws.tool = t), ws.emit())}>
              {label}
            </button>
          ))}
        </div>
        <button className="push" title="Put a picture on this card (it is turned into black and white)" onClick={() => ((ws.panels.picture = true), ws.emit())}>Picture</button>
      </div>
      <div className="ab-group" role="group" aria-label="Cards">
        <span className="ab-label">Card</span>
        <button className="push" title="Add a card after this one" onClick={() => ws.addCard(false)}>+ New</button>
        <button className="push" title="Copy this card, with everything on it" onClick={() => ws.duplicateCard(ws.cardId)}>Duplicate</button>
        <button className="push" title="Delete this card" onClick={() => ws.confirm("Delete this card and everything on it?", "Delete", () => { const m = ws.deleteCard(ws.cardId); if (m) ws.alert("Can't delete", m); })}>Delete</button>
        <button className="push" aria-pressed={ws.bgEditing} title="Parts on the background show on every card that shares it" onClick={() => ((ws.bgEditing = !ws.bgEditing), ws.select(null))}>
          {ws.bgEditing ? "Back to the card" : "Background"}
        </button>
      </div>
      <div className="ab-group" role="group" aria-label="Scripts">
        <span className="ab-label">Script of</span>
        <button className="push" disabled={!selected} onClick={() => ws.selection !== null && ws.lens && scriptOf(ws.lens)()}>Selected part</button>
        <button className="push" onClick={scriptOf({ type: "card", id: ws.cardId })}>Card</button>
        <button className="push" onClick={scriptOf({ type: "background", id: ws.card!.background })}>Background</button>
        <button className="push" onClick={scriptOf({ type: "stack" })}>Stack</button>
        <button className="push" disabled={!selected} title="Name, style and settings of the selected part" onClick={() => ws.selection !== null && ((ws.panels.info = ws.selection), ws.emit())}>Info</button>
      </div>
      <p className="authorbar-hint" aria-live="polite">{authorHint(ws)}</p>
    </div>
  );
}

function NavBar({ ws, extra }: { ws: Workspace; extra?: ReactNode }) {
  const stack = ws.stack!;
  const i = stack.cards.findIndex((c) => c.id === ws.cardId);
  return (
    <div className="navbar">
      <button className="nav-btn" onClick={() => void ws.goRelative("prev")} aria-label="Previous card">
        <span aria-hidden="true">‹</span>
      </button>
      <span className="nav-where">
        <strong>{ws.card?.name || "Untitled card"}</strong>
        <span>
          {i + 1} of {stack.cards.length}
        </span>
      </span>
      <button className="nav-btn" onClick={() => void ws.goRelative("next")} aria-label="Next card">
        <span aria-hidden="true">›</span>
      </button>
      <span className="nav-sep" />
      <label className="switch">
        <input type="checkbox" checked={ws.showScripts} onChange={() => ((ws.showScripts = !ws.showScripts), ws.emit())} />
        <span>Reveal scripts</span>
      </label>
      {/* with scripts revealed, the scripts that are not on a part are one click away too */}
      {ws.showScripts && ws.mode === "browse" && (
        <span className="reveal-more">
          <button className="link" data-sound="open" onClick={() => ((ws.panels.script = { ref: { type: "card", id: ws.cardId } }), ws.emit())}>Card script</button>
          <button className="link" data-sound="open" onClick={() => ((ws.panels.script = { ref: { type: "stack" } }), ws.emit())}>Stack script</button>
        </span>
      )}
      {extra}
    </div>
  );
}

type PanelState = "open" | "shaded" | "hidden";

/** The title bar of a side panel: red hides it (the dock keeps a way back), yellow rolls it up to its title. */
function PanelBar({ title, state, setState }: { title: string; state: PanelState; setState: (s: PanelState) => void }) {
  return (
    <div className="panel-bar" onDoubleClick={() => setState(state === "shaded" ? "open" : "shaded")}>
      <Lights onClose={() => setState("hidden")} closeLabel={`Hide ${title}`} onMinimize={() => setState(state === "shaded" ? "open" : "shaded")} />
      <span>{title}</span>
    </div>
  );
}

export function StackScreen({ ws, left }: { ws: Workspace; left?: ReactNode }) {
  const [lensOpen, setLensOpen] = useState(false);
  // the card gets the room: side panels start hidden and come back from the dock (the tour needs its script panel)
  const [rail, setRail] = useState<PanelState>(left ? "open" : "hidden");
  const [lens, setLens] = useState<PanelState>(left ? "open" : "hidden");
  const [focus, setFocus] = useState(false);
  const stack = ws.stack!;
  const win = useDockWindow(stack.name, "stack");

  // authoring needs both panels: the cards on the left, the script of what is selected on the right. On screens up to
  // 1240 px the script panel is a drawer over the card, so there only the card list opens (the dock opens the drawer).
  useEffect(() => {
    if (ws.mode !== "author") return;
    setRail((s) => (s === "open" ? s : "open"));
    if (matchMedia("(min-width: 1241px)").matches) setLens((s) => (s === "open" ? s : "open"));
    setFocus(false);
  }, [ws.mode]);

  // scripts are edited in the script panel when it is on screen beside the card (see ScriptLens); otherwise in a window
  const [wide, setWide] = useState(() => matchMedia("(min-width: 1241px)").matches);
  useEffect(() => {
    const mq = matchMedia("(min-width: 1241px)");
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const docked = wide && lens === "open" && !focus;
  useLayoutEffect(() => {
    if (ws.editorDocked !== docked) {
      ws.editorDocked = docked;
      ws.emit();
    }
    return () => {
      ws.editorDocked = false;
    };
  }, [docked, ws]);

  // a hidden panel leaves a dock item that brings it back
  useEffect(() => {
    if (rail === "hidden") dockEntries.add({ id: "panel-rail", title: "Cards", glyph: "cards", restore: () => setRail("open") });
    else dockEntries.remove("panel-rail");
    if (lens === "hidden") dockEntries.add({ id: "panel-lens", title: "Script", glyph: "script", restore: () => setLens("open") });
    else dockEntries.remove("panel-lens");
    return () => (dockEntries.remove("panel-rail"), dockEntries.remove("panel-lens"));
  }, [rail, lens]);

  const titlebar = (
    <>
      <Lights onClose={() => ws.goHome()} closeLabel="Close the stack" onMinimize={win.available ? win.minimize : undefined} onZoom={() => setFocus((f) => !f)} zoomed={focus} />
      <span>{stack.name}</span>
    </>
  );
  return (
    <div className={`stackscreen ${lensOpen ? "lens-open" : ""}${focus ? " focus" : ""}${ws.panels.script && ws.editorDocked ? " editing" : ""}`} data-rail={rail} data-lens={lens}>
      {left ?? <Rail ws={ws} bar={<PanelBar title="Cards" state={rail} setState={setRail} />} />}
      <main id="main" tabIndex={-1} className="stage-col">
        {ws.mode === "author" && <AuthorBar ws={ws} />}
        <CardView ws={ws} className={`stage${win.minimized ? " minimized" : ""}`} titlebar={titlebar} wrapRef={win.ref as React.Ref<HTMLDivElement>} wrapStyle={win.origin ? { ["--origin" as string]: win.origin } : undefined} />
        <NavBar ws={ws} extra={<button className="push lens-toggle" aria-expanded={lensOpen} onClick={() => setLensOpen(!lensOpen)}>Scripts</button>} />
      </main>
      <ScriptLens ws={ws} bar={<PanelBar title="Script" state={lens} setState={setLens} />} />
    </div>
  );
}