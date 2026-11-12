import { useEffect, useMemo, useRef, useState } from "react";
import { formatScript } from "../interpreter/formatter";
import { parseScript } from "../interpreter/parser";
import type { ObjectRef } from "../model/types";
import { STARTERS, insertStarter, type Starter, type StarterFor } from "./starters";
import type { Workspace } from "./store";

const WHEN: Record<StarterFor, string> = {
  button: "when someone clicks it",
  field: "when someone clicks or types in it",
  card: "when something happens on this card",
  background: "for every card with this background",
  stack: "for the whole stack",
};

/** Is there a field with this name on the open card or its background? */
function hasField(ws: Workspace, name: string): boolean {
  const card = ws.card;
  const bg = ws.stack?.backgrounds.find((b) => b.id === card?.background);
  return [...(card?.parts ?? []), ...(bg?.parts ?? [])].some((p) => p.kind === "field" && p.name.toLowerCase() === name.toLowerCase());
}
import { Window } from "./Window";

function opensBlock(line: string): boolean {
  const t = line.trim().toLowerCase();
  return /^(on|function|repeat|else)\b/.test(t) || (/^(else\s+)?if\b/.test(t) && /\bthen$/.test(t));
}

const APPLY_AFTER_MS = 600;

/**
 * Edits one script. Two forms:
 *  - floating (narrow screens): a window with Save and Cancel, as before
 *  - docked (wide screens): it sits in the script panel beside the card, never over it. A script that parses is applied by
 *    itself shortly after you stop typing, so the loop is: change a word, click the button on the card, see it. Nothing
 *    is applied while the script has a mistake, and the last good version keeps running.
 */
export function ScriptEditor({ ws, target, docked = false }: { ws: Workspace; target: { ref: ObjectRef; line?: number }; docked?: boolean }) {
  const { ref, line } = target;
  const original = useMemo(() => ws.runner!.scriptOf(ref), [ws, ref]);
  const [text, setText] = useState(original);
  const [applied, setApplied] = useState(original); // what the stack is running now (docked)
  const [errors, setErrors] = useState(() => errorsOf(original));
  const [confirmClose, setConfirmClose] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const saveBtn = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const applyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = text !== (docked ? applied : original);
  const name = ws.runner!.describe(ref);

  function errorsOf(t: string) {
    if (!t.trim()) return [];
    const r = parseScript(t);
    return r.ok ? [] : r.errors;
  }

  useEffect(() => {
    ws.track({ kind: "scriptOpened", ref });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (applyTimer.current) clearTimeout(applyTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (line && area.current) {
      const lines = original.split("\n");
      const start = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
      area.current.focus();
      area.current.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    }
  }, [line, original]);

  /** Docked: put the text in the stack now, if it has no mistakes. Returns whether it did. */
  const applyNow = (t: string): boolean => {
    if (applyTimer.current) clearTimeout(applyTimer.current);
    const errs = errorsOf(t);
    setErrors(errs);
    if (errs.length > 0) return false;
    if (t !== applied) {
      ws.saveScript(ref, t, "lens-edit");
      setApplied(t);
    }
    return true;
  };

  const change = (t: string) => {
    setText(t);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setErrors(errorsOf(t)), docked ? 400 : 1000);
    if (docked) {
      if (applyTimer.current) clearTimeout(applyTimer.current);
      applyTimer.current = setTimeout(() => applyNow(t), APPLY_AFTER_MS);
    }
  };

  const close = () => {
    ws.panels.script = null;
    ws.emit();
  };
  const tryClose = () => {
    if (!dirty) return close();
    if (docked && applyNow(text)) return close(); // it was fine: put it in, then leave
    setConfirmClose(true);
  };
  const save = () => {
    if (docked) {
      applyNow(text);
      return;
    }
    ws.saveScript(ref, text);
    const errs = errorsOf(text);
    setErrors(errs);
    if (errs.length) ws.alert("Saved, but the script has an error", `The broken handlers won't run until it's fixed.\n\n${errs[0]!.message}`);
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
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && docked) {
      e.preventDefault();
      applyNow(text);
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

  // starters: an empty script shows them straight away; Examples brings them back later
  const ownerKind: StarterFor = ref.type === "part" ? (ws.findPart(ref.id)?.kind === "field" ? "field" : "button") : ref.type;
  const starters = STARTERS[ownerKind];
  const [showStarters, setShowStarters] = useState(!original.trim());
  const [needNote, setNeedNote] = useState("");
  const useStarter = (st: Starter) => {
    change(insertStarter(text, st));
    setShowStarters(false);
    const missing = st.needs && !hasField(ws, st.needs.name);
    setNeedNote(missing ? `This example uses a field named "${st.needs!.name}". Add one with the Field tool, double-click it and name it ${st.needs!.name}.` : "");
    requestAnimationFrame(() => area.current?.focus());
  };
  const starterPicker = showStarters && (
    <div className="starters" role="group" aria-label="Start from an example">
      <span className="starters-head">{text.trim() ? "Add an example:" : `This script is empty. It runs ${WHEN[ownerKind]}. Start from an example:`}</span>
      {starters.map((st) => (
        <button key={st.label} className="chip" onClick={() => useStarter(st)} title={st.script.split("\n").slice(1, -1).join("\n")}>{st.label}</button>
      ))}
    </div>
  );

  const lineCount = text.split("\n").length;
  const bad = new Set(errors.map((e) => e.line));

  const editor = (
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
        rows={docked ? Math.min(16, Math.max(8, lineCount + 1)) : 14}
      />
    </div>
  );
  // docked: say plainly whether what is on the card is running this text
  const status = docked ? (errors.length > 0 ? "Not applied yet. The card is still running the last good version." : dirty ? "Applying..." : "Applied. Click the button on the card to try it.") : null;
  const problems = (
    <ul className="errors" aria-live="polite">
      {needNote && <li>{needNote}</li>}
      {errors.length === 0 ? <li>{status ?? "No mistakes found."}</li> : errors.map((e, i) => <li key={i}>{e.message}</li>)}
      {docked && errors.length > 0 && <li>{status}</li>}
    </ul>
  );
  const tools = (
    <>
      <button className="push" aria-pressed={!!showStarters} onClick={() => setShowStarters((v) => !v)} title="Ready-made scripts to start from">Examples</button>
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
    </>
  );
  const confirm = (
    <div className="win-actions" role="alert">
      <span>{docked ? "This script has a mistake, so the last change is not applied." : "Save your changes?"}</span>
      {!docked && <button className="push default" onClick={save}>Save</button>}
      <button className="push" onClick={close}>{docked ? "Leave anyway" : "Discard"}</button>
      <button className="push" onClick={() => setConfirmClose(false)}>Keep editing</button>
    </div>
  );

  if (docked) {
    return (
      <section className="lens-editor" aria-label={`Editing the script of ${name}`}>
        <header className="lens-head">
          <span className="lens-eyebrow">Editing the script of</span>
          <h2 className="lens-title">{name}</h2>
        </header>
        {starterPicker}
        {editor}
        {problems}
        {confirmClose ? (
          confirm
        ) : (
          <div className="win-actions">
            {tools}
            <button ref={saveBtn} className="push default" onClick={tryClose}>Done</button>
          </div>
        )}
        <p className="lens-tip">Changes apply by themselves. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> applies now.</p>
      </section>
    );
  }

  return (
    <Window title={`Script of ${name}`} onClose={tryClose} width={560} x={150} y={60}>
      {starterPicker}
      {editor}
      {problems}
      {confirmClose ? (
        confirm
      ) : (
        <div className="win-actions">
          {tools}
          <button className="push" onClick={tryClose}>Cancel</button>
          <button ref={saveBtn} className="push default" onClick={save} disabled={!dirty}>Save</button>
        </div>
      )}
    </Window>
  );
}
