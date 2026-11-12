import { useState } from "react";
import type { Button, Field, Part } from "../model/types";
import type { Workspace } from "./store";
import { Window } from "./Window";

const BTN_STYLES = ["transparent", "opaque", "rectangle", "roundRect", "shadow", "checkBox", "radioButton"];
const FLD_STYLES = ["transparent", "opaque", "rectangle", "shadow", "scrolling"];

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function InfoWindow({ ws, id }: { ws: Workspace; id: number }) {
  const close = () => {
    ws.panels.info = null;
    ws.emit();
  };
  if (id < 0) return <ObjectInfo ws={ws} which={id} close={close} />;
  const part = ws.findPart(id);
  if (!part) return null;
  return <PartInfo ws={ws} part={part} close={close} />;
}

function ObjectInfo({ ws, which, close }: { ws: Workspace; which: number; close: () => void }) {
  const stack = ws.stack!;
  const card = ws.card!;
  const bg = stack.backgrounds.find((b) => b.id === card.background)!;
  const target = which === -1 ? card : which === -2 ? bg : stack;
  const ref = which === -1 ? ({ type: "card", id: card.id } as const) : which === -2 ? ({ type: "background", id: bg.id } as const) : ({ type: "stack" } as const);
  const [name, setName] = useState(target.name);
  const title = which === -1 ? "Card info" : which === -2 ? "Background info" : "Stack info";
  const apply = () => {
    ws.edit((s) => {
      if (which === -3) s.name = name.slice(0, 100) || "Untitled";
      else if (which === -1) s.cards.find((c) => c.id === card.id)!.name = name.slice(0, 100);
      else s.backgrounds.find((b) => b.id === bg.id)!.name = name.slice(0, 100);
    });
  };
  return (
    <Window title={title} onClose={close} width={380} x={200} y={90}>
      <label className="row">
        <span>Name</span>
        <input className="txt" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      </label>
      {which === -1 && <p className="hint">Card {stack.cards.findIndex((c) => c.id === card.id) + 1} of {stack.cards.length}, id {card.id}</p>}
      <div className="win-actions">
        <button className="push" onClick={() => { apply(); ws.panels.info = null; ws.panels.script = { ref }; ws.emit(); }}>Script...</button>
        <button className="push" onClick={close}>Cancel</button>
        <button className="push default" onClick={() => { apply(); close(); }}>OK</button>
      </div>
    </Window>
  );
}

function PartInfo({ ws, part, close }: { ws: Workspace; part: Part; close: () => void }) {
  const [d, setD] = useState<Record<string, unknown>>({ name: part.name, visible: part.visible, textSize: part.textSize, style: "style" in part ? part.style : "", ...(part.kind === "button" ? { enabled: part.enabled, autoHilite: part.autoHilite, family: part.family, showName: part.showName } : {}), ...(part.kind === "field" ? { lockText: part.lockText, sharedText: part.sharedText } : {}) });
  const set = (k: string, v: unknown) => setD((o) => ({ ...o, [k]: v }));
  const b = part as Button;
  const f = part as Field;
  void b; void f;
  const savePart = () => {
    ws.updatePart(part.id, { ...d, name: String(d.name).slice(0, 100), textSize: Math.max(6, Math.min(48, Number(d.textSize) || 12)), ...(part.kind === "button" ? { family: Math.max(0, Math.min(15, Math.floor(Number(d.family) || 0))) } : {}) });
  };
  const ok = () => {
    savePart();
    close();
  };
  return (
    <Window title={`${part.kind[0]!.toUpperCase()}${part.kind.slice(1)} info`} onClose={close} width={380} x={200} y={90}>
      <label className="row">
        <span>Name</span>
        <input className="txt" value={String(d.name)} maxLength={100} onChange={(e) => set("name", e.target.value)} />
      </label>
      {part.kind !== "graphic" && (
        <label className="row">
          <span>Style</span>
          <select className="txt" value={String(d.style)} onChange={(e) => set("style", e.target.value)}>
            {(part.kind === "button" ? BTN_STYLES : FLD_STYLES).map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      )}
      <label className="row">
        <span>Text size</span>
        <input className="txt" type="number" min={6} max={48} value={String(d.textSize)} onChange={(e) => set("textSize", e.target.value)} />
      </label>
      <Check label="Visible" checked={!!d.visible} onChange={(v) => set("visible", v)} />
      {part.kind === "button" && (
        <>
          <Check label="Enabled" checked={!!d.enabled} onChange={(v) => set("enabled", v)} />
          <Check label="Show name" checked={!!d.showName} onChange={(v) => set("showName", v)} />
          <Check label="Auto hilite (check boxes and radio buttons)" checked={!!d.autoHilite} onChange={(v) => set("autoHilite", v)} />
          <label className="row">
            <span>Family</span>
            <input className="txt" type="number" min={0} max={15} value={String(d.family)} onChange={(e) => set("family", e.target.value)} />
          </label>
        </>
      )}
      {part.kind === "field" && (
        <>
          <Check label="Lock text (players can't type in it)" checked={!!d.lockText} onChange={(v) => set("lockText", v)} />
          <Check label="Shared text (same on every card of this background)" checked={!!d.sharedText} onChange={(v) => set("sharedText", v)} />
        </>
      )}
      <div className="win-actions">
        <button className="push" onClick={() => { ws.duplicatePart(part.id); close(); }}>Duplicate</button>
        <button className="push" onClick={() => { ws.deletePart(part.id); close(); }}>Delete</button>
        <button className="push" onClick={() => { savePart(); ws.panels.info = null; ws.panels.script = { ref: { type: "part", id: part.id, layer: ws.runner!.findPart(part.id)!.layer, owner: ws.runner!.findPart(part.id)!.owner } }; ws.emit(); }}>Script...</button>
        <button className="push" onClick={close}>Cancel</button>
        <button className="push default" onClick={ok}>OK</button>
      </div>
    </Window>
  );
}
