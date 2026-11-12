import type { ReactNode } from "react";
// The script lens: the script of whatever you point at, always on screen beside the card.
// It is the product's promise made visible: every button is a short script you can read.

import type { ObjectRef, Part } from "../model/types";
import { Highlighted, plainWords } from "./highlight";
import { ScriptEditor } from "./ScriptEditor";
import type { Workspace } from "./store";

function sameRef(a: ObjectRef | null, b: ObjectRef): boolean {
  return !!a && JSON.stringify(a) === JSON.stringify(b);
}

export function ScriptLens({ ws, bar }: { ws: Workspace; bar?: ReactNode }) {
  const runner = ws.runner!;
  const card = ws.card!;
  const bg = ws.stack!.backgrounds.find((b) => b.id === card.background)!;
  const target: ObjectRef = ws.lens ?? { type: "card", id: card.id };
  const script = runner.scriptOf(target);
  const name = runner.describe(target);
  const words = plainWords(script);
  const scripted: { p: Part; ref: ObjectRef }[] = [
    ...bg.parts.filter((p) => p.script.trim() && p.visible).map((p) => ({ p, ref: { type: "part", id: p.id, layer: "background", owner: bg.id } as ObjectRef })),
    ...card.parts.filter((p) => p.script.trim() && p.visible).map((p) => ({ p, ref: { type: "part", id: p.id, layer: "card", owner: card.id } as ObjectRef })),
  ];
  const edit = () => {
    ws.panels.script = { ref: target };
    ws.emit();
  };
  // on a wide screen the editor lives here, in the panel, so the card stays in view while you change a word
  const editing = !ws.player && ws.editorDocked && ws.panels.script !== null;
  const pick = (ref: ObjectRef) => {
    if (editing) ws.panels.script = { ref };
    if (JSON.stringify(ref) === JSON.stringify(ws.lens)) ws.emit();
    else ws.lensOn(ref);
  };
  const explain = () => {
    ws.panels.help = { kind: "explain", ref: target, script, problem: "" };
    ws.emit();
  };

  return (
    <aside className="lens" aria-label="Script lens">
      {bar}
      {editing ? (
        <ScriptEditor key={JSON.stringify(ws.panels.script)} ws={ws} target={ws.panels.script!} docked />
      ) : (
        <header className="lens-head">
          <span className="lens-eyebrow">Script of</span>
          <h2 className="lens-title">{name}</h2>
        </header>
      )}
      {editing ? null : script.trim() ? (
        <>
          {words.length > 0 && (
            <ul className="lens-words" aria-label="In plain words">
              {words.map((w, i) => (
                <li key={i}>
                  <span className="lens-when">{w.when}</span>
                  <span className="lens-what">{w.what}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="lens-code">
            <Highlighted text={script} label={`Script of ${name}`} />
          </div>
          <div className="lens-actions">
            <button className="push default" onClick={edit}>{ws.player ? "Read it" : "Edit script"}</button>
            {!ws.player && <button className="push" onClick={explain}>Explain it</button>}
          </div>
        </>
      ) : (
        <p className="lens-empty">{target.type === "card" ? "This card has no script of its own." : "This has no script yet."} {ws.mode === "author" && !ws.player ? "Write one with Edit script." : "Point at a button to read its script."}</p>
      )}
      {scripted.length > 0 && (
        <div className="lens-list">
          <span className="lens-eyebrow">Scripts on this card</span>
          <div className="chips" role="listbox" aria-label="Scripts on this card">
            {scripted.map(({ p, ref }) => (
              <span
                key={p.id}
                role="option"
                tabIndex={0}
                aria-selected={sameRef(editing ? ws.panels.script?.ref ?? null : ws.lens, ref)}
                className={`chip ${sameRef(editing ? ws.panels.script?.ref ?? null : ws.lens, ref) ? "on" : ""}`}
                onClick={() => pick(ref)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick(ref))}
                onDoubleClick={() => ((ws.panels.script = { ref }), ws.emit())}
              >
                {p.name || p.kind}
              </span>
            ))}
          </div>
        </div>
      )}
      {!editing && (ws.mode === "author" && !ws.player ? (
        <p className="lens-tip">Click a part on the card to show its script here, or use <strong>Script of</strong> above the card for the card, background or stack. Press <strong>Edit script</strong> to change it.</p>
      ) : (
        <p className="lens-tip">Point at a button to read its script here. Press <strong>Edit script</strong> to change it. <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + click on a button is the shortcut.</p>
      ))}
    </aside>
  );
}
