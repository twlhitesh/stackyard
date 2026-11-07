import { useMemo, useRef, useState } from "react";
import { REFERENCE } from "../interpreter/reference";
import { newStack } from "../model/types";
import { SAMPLES } from "../samples";
import { importStackFile } from "../export/importFile";
import type { Workspace } from "./store";
import { Window } from "./Window";

export function MessageBoxWindow({ ws }: { ws: Workspace }) {
  const [line, setLine] = useState("");
  const history = useRef<string[]>([]);
  const at = useRef(-1);
  const close = () => {
    ws.panels.msgbox = false;
    ws.emit();
  };
  return (
    <Window title="Message" onClose={close} width={420} x={Math.max(10, window.innerWidth / 2 - 210)} y={window.innerHeight - 170}>
      <input
        className="txt msgbox-input"
        aria-label="Type a HyperTalk line and press Enter"
        placeholder='Try: put 2 + 2   or   go to next card'
        value={line}
        maxLength={400}
        spellCheck={false}
        onChange={(e) => setLine(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && line.trim()) {
            history.current = [...history.current.filter((h) => h !== line), line].slice(-50);
            at.current = -1;
            void ws.runLine(line);
            setLine("");
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const h = history.current;
            if (!h.length) return;
            at.current = e.key === "ArrowUp" ? (at.current < 0 ? h.length - 1 : Math.max(0, at.current - 1)) : at.current < 0 ? -1 : at.current + 1;
            if (at.current >= h.length) at.current = -1;
            setLine(at.current < 0 ? "" : h[at.current]!);
          }
        }}
      />
      <div className="msgbox-input" aria-live="polite" style={{ minHeight: 24, whiteSpace: "pre-wrap" }}>{ws.msgText}</div>
    </Window>
  );
}

export function ReferenceWindow({ ws, initial }: { ws: Workspace; initial: string }) {
  const [q, setQ] = useState(initial);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    return REFERENCE.filter((r) => !t || r.name.toLowerCase().includes(t) || r.text.toLowerCase().includes(t) || r.syntax.toLowerCase().includes(t));
  }, [q]);
  return (
    <Window
      title="HyperTalk reference"
      onClose={() => {
        ws.panels.reference = null;
        ws.emit();
      }}
      width={520}
      x={90}
      y={50}
    >
      <input className="txt" aria-label="Search the reference" placeholder="Search: go, repeat, answer..." value={q} onChange={(e) => setQ(e.target.value)} />
      <div style={{ maxHeight: "60vh", overflow: "auto" }}>
        {hits.length === 0 && <p>Nothing matches. Try another word.</p>}
        {hits.map((r) => (
          <div className="ref-entry" key={r.name + r.kind}>
            <strong>{r.name}</strong> <span className="hint">({r.kind})</span>
            <code>{r.syntax}</code>
            <div>{r.text}</div>
            <pre>{r.example}</pre>
          </div>
        ))}
      </div>
    </Window>
  );
}

export function LibraryWindow({ ws }: { ws: Workspace }) {
  const [name, setName] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const close = () => {
    ws.panels.library = false;
    ws.emit();
  };
  const list = ws.libraryList;
  return (
    <Window title="Stacks" onClose={close} width={460} x={ws.stack ? Math.max(10, window.innerWidth / 2 - 230) : Math.max(10, window.innerWidth - 460 - 24)} y={60}>
      {!ws.stack && <p>Pick a sample to start. It needs no account and no AI. To have the AI build a stack for you, use the AI menu (adults only, and please don't type private information).</p>}
      {!ws.library.persistent && <p role="alert">This browser won't let me save, so your stacks stay in memory until you close the page. Export them to keep them.</p>}
      <h2 style={{ margin: 0, fontSize: 16 }}>Samples</h2>
      <ul className="list">
        {SAMPLES.map((s) => (
          <li key={s.key}>
            <button
              onClick={() => {
                close();
                void ws.openStack(s.build(), null);
              }}
            >
              <strong>{s.name}</strong>: {s.blurb}
            </button>
          </li>
        ))}
      </ul>
      <h2 style={{ margin: 0, fontSize: 16 }}>Your stacks</h2>
      {list.length === 0 ? (
        <p className="hint">Nothing saved yet. Open a sample, or make a new stack.</p>
      ) : (
        <ul className="list">
          {list.map((m) => (
            <li key={m.id} style={{ display: "flex" }}>
              <button style={{ flex: 1 }} onClick={() => (close(), ws.openFromLibrary(m.id))}>{m.name || "Untitled"}</button>
              <button style={{ width: "auto" }} aria-label={`Duplicate ${m.name}`} onClick={() => {
                const r = ws.library.load(m.id);
                if (r.ok) {
                  const copy = { ...r.stack, name: r.stack.name + " copy" };
                  ws.library.save(ws.library.newId(), copy);
                  ws.libraryList = ws.library.list();
                  ws.emit();
                }
              }}>Copy</button>
              <button style={{ width: "auto" }} aria-label={`Delete ${m.name}`} onClick={() => ws.confirm(`Delete "${m.name}"? This can't be undone.`, "Delete", () => ws.removeFromLibrary(m.id))}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <input className="txt" aria-label="Name for a new stack" placeholder="Name for a new stack" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        <button
          className="push default"
          onClick={() => {
            close();
            void ws.openStack(newStack(name.trim() || "Untitled"), null);
          }}
        >
          New
        </button>
      </div>
      <div className="win-actions">
        <input ref={fileInput} type="file" accept=".html,.htm,.json" className="sr-only" aria-label="Choose a stack file to import" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const r = await importStackFile(f);
          if (!r.ok) return ws.alert("Can't import that file", r.error);
          const taken = new Set(ws.libraryList.map((m) => m.name));
          const stack = r.stack;
          if (taken.has(stack.name)) stack.name += " copy";
          close();
          void ws.openStack(stack, null);
        }} />
        <button className="push" onClick={() => fileInput.current?.click()}>Import a stack file...</button>
      </div>
    </Window>
  );
}
