import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pip } from "./Sprite";
import type { Workspace } from "./store";

/** Modal shell: moves focus in, keeps it inside, and gives it back afterwards (Requirement 30.6). */
function Modal({ children, label, onCancel }: { children: ReactNode; label: string; onCancel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const focusables = () => [...el.querySelectorAll<HTMLElement>("button, input, textarea, select, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.hasAttribute("disabled"));
    (el.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      } else if (e.key === "Tab") {
        const f = focusables();
        if (f.length === 0) return;
        const first = f[0]!;
        const last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      }
    };
    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onCancel]);
  return (
    <div className="dialog-scrim">
      <div className="dialog" role="dialog" aria-modal="true" aria-label={label} ref={ref}>
        {children}
      </div>
    </div>
  );
}

export function Dialogs({ ws }: { ws: Workspace }) {
  const d = ws.dialog;
  const [value, setValue] = useState("");
  useEffect(() => {
    if (d?.kind === "ask") setValue(d.dflt);
  }, [d]);
  if (!d) return null;

  if (d.kind === "answer") {
    const done = (s: string) => {
      ws.closeDialog();
      d.resolve(s);
    };
    return (
      <Modal label="Message" onCancel={() => done(d.buttons[0]!)}>
        <p>{d.text}</p>
        <div className="win-actions">
          {d.buttons.map((b, i) => (
            <button key={i} className={`push ${i === d.buttons.length - 1 ? "default" : ""}`} data-autofocus={i === d.buttons.length - 1 || undefined} onClick={() => done(b)}>{b}</button>
          ))}
        </div>
      </Modal>
    );
  }

  if (d.kind === "ask") {
    const done = (s: string | null) => {
      ws.closeDialog();
      d.resolve(s);
    };
    return (
      <Modal label="Question" onCancel={() => done(null)}>
        <label>
          <p>{d.question}</p>
          <input className="txt" data-autofocus value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && done(value)} maxLength={1000} />
        </label>
        <div className="win-actions">
          <button className="push" onClick={() => done(null)}>Cancel</button>
          <button className="push default" onClick={() => done(value)}>OK</button>
        </div>
      </Modal>
    );
  }

  if (d.kind === "error") {
    const e = d.error;
    return (
      <Modal label="Script error" onCancel={() => ws.closeDialog()}>
        <div className="dialog-head"><Pip mood="oops" scale={3} /><h2>Something went wrong in a script</h2></div>
        <p>{e.message}</p>
        <p className="hint">{e.objectName}{e.handlerName ? `, in \`${e.handlerName}\`` : ""}{e.line ? `, line ${e.line}` : ""}</p>
        <div className="win-actions">
          <button className="push" onClick={() => ws.closeDialog()}>Cancel</button>
          {e.ref && !ws.player && (
            <button
              className="push"
              onClick={() => {
                ws.closeDialog();
                ws.panels.help = { kind: "fix", ref: e.ref!, script: ws.runner!.scriptOf(e.ref!), problem: `${e.message} (${e.objectName}${e.handlerName ? `, in ${e.handlerName}` : ""}${e.line ? `, line ${e.line}` : ""})` };
                ws.emit();
              }}
            >
              Fix it
            </button>
          )}
          {e.ref && (
            <button
              className="push default"
              data-autofocus
              onClick={() => {
                ws.closeDialog();
                ws.panels.script = { ref: e.ref!, line: e.line || undefined };
                ws.emit();
              }}
            >
              Script
            </button>
          )}
        </div>
      </Modal>
    );
  }

  if (d.kind === "confirm") {
    return (
      <Modal label="Please confirm" onCancel={() => ws.closeDialog()}>
        <p>{d.text}</p>
        <div className="win-actions">
          <button className="push default" data-autofocus onClick={() => ws.closeDialog()}>Cancel</button>
          <button
            className="push"
            onClick={() => {
              ws.closeDialog();
              d.onOk();
            }}
          >
            {d.ok}
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal label={d.title} onCancel={() => ws.closeDialog()}>
      <h2>{d.title}</h2>
      <p>{d.text}</p>
      <div className="win-actions">
        <button className="push default" data-autofocus onClick={() => ws.closeDialog()}>OK</button>
      </div>
    </Modal>
  );
}
