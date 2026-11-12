import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Lights } from "./Lights";
import { uiSound } from "./sound";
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
    <m.div className="dialog-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.16 } }} transition={{ duration: 0.18 }}>
      <m.div className="dialog" role="dialog" aria-modal="true" aria-label={label} ref={ref} initial={{ opacity: 0, scale: 0.94, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.14 } }} transition={{ type: "spring", bounce: 0.2, visualDuration: 0.38 }}>
        <div className="dialog-bar">
          <Lights onClose={onCancel} closeLabel="Close" />
          <span>{label}</span>
        </div>
        <div className="dialog-body">{children}</div>
      </m.div>
    </m.div>
  );
}

export function Dialogs({ ws }: { ws: Workspace }) {
  const d = ws.dialog;
  // the dialog stays mounted while it leaves, so it can animate out with its own text
  return <AnimatePresence>{d && <DialogBody key={`${d.kind}:${"title" in d ? d.title : ""}`} ws={ws} d={d} />}</AnimatePresence>;
}

function DialogBody({ ws, d }: { ws: Workspace; d: NonNullable<Workspace["dialog"]> }) {
  const [value, setValue] = useState(d.kind === "ask" ? d.dflt : "");
  // a dialog arrives with a sound: a low pair for a script error, the opening pair for anything else
  useEffect(() => {
    if (ws.settings.sound) uiSound(d.kind === "error" ? "error" : "open");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        <div className="dialog-head"><Pip mood="oops" scale={3} /><h2>A script hit a problem</h2></div>
        <p>{e.message}</p>
        <p className="hint">{e.objectName}{e.handlerName ? `, in \`${e.handlerName}\`` : ""}{e.line ? `, line ${e.line}` : ""}</p>
        <div className="win-actions">
          <button className="push" onClick={() => ws.closeDialog()}>Close</button>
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
              Open the script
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
