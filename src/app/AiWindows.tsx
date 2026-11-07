import { useEffect, useRef, useState } from "react";
import type { ChangeEntry } from "../ai/changes";
import { confirmAdult, fetchStatus, getJudgeCode, isAdultConfirmed, runGeneration, setJudgeCode } from "../ai/client";
import type { StatusResponse } from "../ai/protocol";
import type { Workspace } from "./store";
import { Pip } from "./Sprite";
import { Window } from "./Window";

const EXAMPLES = ["A flashcard quiz about the planets with a score", "A recipe box with four recipes and a button to find a word", "A choose-your-own-adventure about a lost robot", "A times-table practice game with a score"];
const CHANGE_EXAMPLES = ["Add a score counter", "Add a Home button to every card", "Add a new card with a thank-you message", "Make all the buttons bigger"];

export function useStatus(): StatusResponse | null | undefined {
  const [s, setS] = useState<StatusResponse | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void fetchStatus().then((r) => live && setS(r));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

export function unavailableText(s: StatusResponse | null | undefined): string {
  if (s === null) return "I couldn't reach the AI helper. Everything else in Stackyard works.";
  if (s?.state === "off") return "The AI helper is turned off right now. Everything else in Stackyard works.";
  if (s?.state === "out_of_quota") return "The AI helper is resting until tomorrow (it resets at midnight Pacific Time). Everything else in Stackyard works. Have an access code? Use AI > I have an access code.";
  return "";
}

function Prompt({ ws, mode }: { ws: Workspace; mode: "create" | "change" }) {
  const status = useStatus();
  const [text, setText] = useState("");
  const [adult, setAdult] = useState(isAdultConfirmed());
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const ctl = useRef<AbortController | null>(null);
  const running = stage !== "";
  const free = status?.mode === "free";
  const blocked = unavailableText(status);
  const min = mode === "create" ? 10 : 3;
  const valid = text.trim().length >= min && text.trim().length <= 2000;
  const close = () => {
    ctl.current?.abort();
    ws.panels.ai = null;
    ws.emit();
  };

  async function go() {
    if (!adult) return;
    confirmAdult();
    setError("");
    ctl.current = new AbortController();
    const res = await runGeneration({ mode, text: text.trim(), stack: mode === "change" ? ws.stack! : undefined, onStage: (s: string) => (setStage(s), ws.setAiStage(s)), signal: ctl.current.signal });
    setStage("");
    ws.setAiStage("");
    if (!res.ok) return res.code === "cancelled" ? undefined : setError(res.message);
    if (res.kind === "stack") {
      ws.panels.ai = null;
      await ws.openStack(res.stack, null);
      return;
    }
    // apply to the stack as it is now, as one undoable step
    const r = res.result;
    ws.edit((s) => {
      s.cards = r.stack.cards;
      s.backgrounds = r.stack.backgrounds;
      s.script = r.stack.script;
      s.nextId = r.stack.nextId;
    });
    ws.changedParts = new Set(r.entries.filter((e) => e.partId && e.kind !== "removed").map((e) => e.partId!));
    ws.panels.ai = null;
    ws.panels.changes = r;
    ws.emit();
  }

  return (
    <Window title={mode === "create" ? "Make a stack with AI" : "Change this stack with AI"} onClose={close} width={520} x={Math.max(10, window.innerWidth / 2 - 260)} y={50}>
      {blocked ? (
        <p role="status">{blocked}</p>
      ) : (
        <>
          <label>
            <span>{mode === "create" ? "Describe the app you want, in plain words." : "Say what to change, in plain words."}</span>
            <textarea className="txt" rows={5} value={text} maxLength={2000} disabled={running} onChange={(e) => setText(e.target.value)} placeholder={mode === "create" ? EXAMPLES[0] : CHANGE_EXAMPLES[0]} />
          </label>
          <div className="hint">{text.trim().length} of 2,000 characters{text.trim().length > 0 && !valid && text.trim().length < min ? `. Write at least ${min}.` : ""}</div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {(mode === "create" ? EXAMPLES : CHANGE_EXAMPLES).map((ex) => (
              <button key={ex} className="push" disabled={running} onClick={() => setText(ex)}>{ex}</button>
            ))}
          </div>
          {!isAdultConfirmed() && (
            <label className="row">
              <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
              <span>I am 18 or older. (The AI helper is for adults. Everything else in Stackyard is for everyone.)</span>
            </label>
          )}
          {free && <p className="hint">Please don't type private information. The free AI service may use what you type to improve its products.</p>}
          <p className="hint">The AI writes plain HyperTalk, then Stackyard tries every button before showing you the result. You can read and change every script.</p>
        </>
      )}
      {running && <p role="status" aria-live="polite" className="busy"><Pip mood="think" scale={3} /> <span>{stage}...</span></p>}
      {error && <p role="alert">{error}</p>}
      <div className="win-actions">
        <button className="push" onClick={close}>{running ? "Cancel" : "Close"}</button>
        {!blocked && <button className="push default" disabled={running || !valid || !adult} onClick={() => void go()}>{mode === "create" ? "Make it" : "Change it"}</button>}
      </div>
    </Window>
  );
}

function lines(s: string | undefined) {
  return (s ?? "").trim() === "" ? "(empty)" : s!;
}

export function ChangesWindow({ ws }: { ws: Workspace }) {
  const r = ws.panels.changes!;
  const [open, setOpen] = useState<ChangeEntry | null>(null);
  const close = () => {
    ws.panels.changes = null;
    ws.changedParts.clear();
    ws.emit();
  };
  return (
    <Window title="What the AI changed" onClose={close} width={560} x={60} y={60}>
      {r.summary && <p>{r.summary}</p>}
      <p className="hint">The changed parts are outlined on the card. You can undo all of this at once with Edit &gt; Undo.</p>
      <ul className="list" aria-label="Changes">
        {r.entries.map((e, i) => (
          <li key={i}>
            <button onClick={() => setOpen(e.oldScript !== e.newScript || e.oldText !== e.newText ? e : null)}>
              {e.kind === "added" ? "Added" : e.kind === "removed" ? "Removed" : "Changed"}: {e.what}
            </button>
          </li>
        ))}
      </ul>
      {r.textChanges.length > 0 && <p role="status">The text of {r.textChanges.length} field{r.textChanges.length > 1 ? "s" : ""} changed: {r.textChanges.map((t) => t.what).join("; ")}.</p>}
      {open && (
        <div className="diff">
          <div><strong>Before</strong><pre>{lines(open.oldText ?? open.oldScript)}</pre></div>
          <div><strong>After</strong><pre>{lines(open.newText ?? open.newScript)}</pre></div>
        </div>
      )}
      <div className="win-actions">
        <button className="push" onClick={() => { ws.undo(); close(); }}>Undo it all</button>
        <button className="push default" onClick={close}>Keep it</button>
      </div>
    </Window>
  );
}

function JudgeWindow({ ws }: { ws: Workspace }) {
  const [code, setCode] = useState(getJudgeCode());
  const close = () => {
    ws.panels.judge = false;
    ws.emit();
  };
  return (
    <Window title="Access code" onClose={close} width={380} x={Math.max(10, window.innerWidth / 2 - 190)} y={90}>
      <p>If you were given an access code (for example, in the Kiroween judging form), enter it here. It lifts the daily limit on the AI helper for this browser session.</p>
      <input className="txt" type="password" autoComplete="off" aria-label="Access code" value={code} onChange={(e) => setCode(e.target.value)} />
      <div className="win-actions">
        <button className="push" onClick={() => { setJudgeCode(""); setCode(""); }}>Forget it</button>
        <button className="push default" onClick={() => { setJudgeCode(code.trim()); close(); }}>Use this code</button>
      </div>
    </Window>
  );
}

function StatsWindow({ ws }: { ws: Workspace }) {
  const s = useStatus();
  const st = s?.stats ?? {};
  const done = st.completed ?? 0;
  const close = () => {
    ws.panels.stats = false;
    ws.emit();
  };
  const row = (label: string, v: number | undefined) => <tr key={label}><td>{label}</td><td style={{ textAlign: "right" }}>{v ?? 0}</td></tr>;
  return (
    <Window title="How the AI is doing" onClose={close} width={440} x={Math.max(10, window.innerWidth / 2 - 220)} y={70}>
      {s === undefined && <p>Loading...</p>}
      {s === null && <p>{unavailableText(null)}</p>}
      {s && (
        <>
          <p>The AI helper is {s.state === "available" ? "ready" : s.state === "off" ? "turned off" : "resting until tomorrow"} ({s.mode === "free" ? "free service" : "paid service"}).</p>
          <p className="hint">Counts for the last 7 days. No prompts, stacks or personal details are stored, only these numbers.</p>
          <table style={{ width: "100%" }}>
            <tbody>
              {row("Requests started", st.started)}
              {row("Finished with a working result", st.completed)}
              {row("Worked on the first try", st.firstTry)}
              {row("Gave up after 3 tries", st.failed)}
              {row("Problems found by the checks", (st.vf_syntax ?? 0) + (st.vf_unknown ?? 0) + (st.vf_reference ?? 0) + (st.vf_runtime ?? 0) + (st.vf_limit ?? 0) + (st.vf_style ?? 0) + (st.vf_format ?? 0))}
              {row("Switched to the backup model", st.fallback)}
              {row("Declined by the safety filter", st.blocks)}
              {row("Turned away by a limit", st.refusals)}
            </tbody>
          </table>
          <p><strong>{done > 0 ? `${Math.round(((st.firstTry ?? 0) / done) * 100)}% of working results needed no fixing.` : "No results yet."}</strong></p>
        </>
      )}
    </Window>
  );
}

export function AiWindows({ ws }: { ws: Workspace }) {
  const p = ws.panels;
  return (
    <>
      {p.ai && (p.ai === "create" || ws.stack) && <Prompt key={p.ai} ws={ws} mode={p.ai} />}
      {p.changes && <ChangesWindow ws={ws} />}
      {p.judge && <JudgeWindow ws={ws} />}
      {p.stats && <StatsWindow ws={ws} />}
    </>
  );
}
