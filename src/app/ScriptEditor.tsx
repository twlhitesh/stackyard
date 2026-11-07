import { useEffect, useMemo, useRef, useState } from "react";
import { formatScript } from "../interpreter/formatter";
import { parseScript } from "../interpreter/parser";
import type { ObjectRef } from "../model/types";
import type { Workspace } from "./store";
import { Window } from "./Window";

function opensBlock(line: string): boolean {
  const t = line.trim().toLowerCase();
  return /^(on|function|repeat|else)\b/.test(t) || (/^(else\s+)?if\b/.test(t) && /\bthen$/.test(t));
}

export function ScriptEditor({ ws, target }: { ws: Workspace; target: { ref: ObjectRef; line?: number } }) {
  const { ref, line } = target;
  const original = useMemo(() => ws.runner!.scriptOf(ref), [ws, ref]);
  const [text, setText] = useState(original);
  const [errors, setErrors] = useState(() => errorsOf(original));
  const [confirmClose, setConfirmClose] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const saveBtn = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = text !== original;
  const name = ws.runner!.describe(ref);

  function errorsOf(t: string) {
    if (!t.trim()) return [];
    const r = parseScript(t);
    return r.ok ? [] : r.errors;
  }

  useEffect(() => {
    if (line && area.current) {
      const lines = original.split("\n");
      const start = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
      area.current.focus();
      area.current.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    }
  }, [line, original]);

  const change = (t: string) => {
    setText(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setErrors(errorsOf(t)), 1000);
  };

  const close = () => {
    ws.panels.script = null;
    ws.emit();
  };
  const tryClose = () => (dirty ? setConfirmClose(true) : close());
  const save = () => {
    ws.saveScript(ref, text);
    const errs = errorsOf(text);
    setErrors(errs);
    if (errs.length) ws.alert("Saved, but the script has a mistake", `The broken handlers will not run until you fix it.\n\n${errs[0]!.message}`);
    else close();
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      saveBtn.current?.focus();
    } else if (e.key === "Tab") {
      e.preventDefault();
      const s = ta.selectionStart;
      change(text.slice(0, s) + "  " + text.slice(ta.selectionEnd));
      requestAnimationFrame(() => ta.setSelectionRange(s + 2, s + 2));
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const s = ta.selectionStart;
      const lineStart = text.lastIndexOf("\n", s - 1) + 1;
      const cur = text.slice(lineStart, s);
      const indent = (/^\s*/.exec(cur)?.[0] ?? "") + (opensBlock(cur) ? "  " : "");
      change(text.slice(0, s) + "\n" + indent + text.slice(ta.selectionEnd));
      requestAnimationFrame(() => ta.setSelectionRange(s + 1 + indent.length, s + 1 + indent.length));
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      save();
    } else if (e.key === "F1") {
      e.preventDefault();
      help();
    }
  };

  const help = () => {
    const ta = area.current!;
    const s = ta.selectionStart;
    const before = /[A-Za-z]*$/.exec(text.slice(0, s))?.[0] ?? "";
    const after = /^[A-Za-z]*/.exec(text.slice(s))?.[0] ?? "";
    ws.panels.reference = { query: before + after };
    ws.emit();
  };

  const askAi = (kind: "explain" | "fix") => {
    ws.panels.help = { kind, ref, script: text, problem: errors.slice(0, 3).map((e) => e.message).join("\n") };
    ws.emit();
  };

  const lineCount = text.split("\n").length;
  const bad = new Set(errors.map((e) => e.line));

  return (
    <Window title={`Script of ${name}`} onClose={tryClose} width={560} x={150} y={60}>
      <div className="editor">
        <div className="gutter" ref={gutter} aria-hidden="true">
          {Array.from({ length: lineCount }, (_, i) => (
            <span key={i} className={bad.has(i + 1) ? "bad" : ""}>{i + 1}</span>
          ))}
        </div>
        <textarea
          ref={area}
          className="script-text"
          aria-label={`Script of ${name}`}
          spellCheck={false}
          value={text}
          onChange={(e) => change(e.target.value)}
          onKeyDown={onKey}
          onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
          rows={14}
        />
      </div>
      <ul className="errors" aria-live="polite">
        {errors.length === 0 ? <li>No mistakes found.</li> : errors.map((e, i) => <li key={i}>{e.message}</li>)}
      </ul>
      {confirmClose ? (
        <div className="win-actions" role="alert">
          <span>Save your changes?</span>
          <button className="push default" onClick={save}>Save</button>
          <button className="push" onClick={close}>Discard</button>
          <button className="push" onClick={() => setConfirmClose(false)}>Keep editing</button>
        </div>
      ) : (
        <div className="win-actions">
          <button className="push" onClick={help} title="Help on the word at the cursor (F1)">Help on word</button>
          <button
            className="push"
            onClick={() => {
              const r = formatScript(text);
              if (r.ok) change(r.text);
              else setErrors(r.errors);
            }}
          >
            Format
          </button>
          <button className="push" onClick={() => askAi("explain")} disabled={!text.trim()} title="Ask the AI to explain this script">Explain</button>
          <button className="push" onClick={() => askAi("fix")} disabled={errors.length === 0} title={errors.length === 0 ? "There are no mistakes to fix" : "Ask the AI to fix the mistakes"}>Fix it</button>
          <button className="push" onClick={tryClose}>Cancel</button>
          <button ref={saveBtn} className="push default" onClick={save} disabled={!dirty}>Save</button>
        </div>
      )}
    </Window>
  );
}
