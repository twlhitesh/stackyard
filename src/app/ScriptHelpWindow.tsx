import { useRef, useState } from "react";
import { confirmAdult, isAdultConfirmed, runScriptHelp, type HelpResult } from "../ai/client";
import { unavailableText, useStatus } from "./AiWindows";
import type { ScriptHelpRequest, Workspace } from "./store";
import { Window } from "./Window";

type Answer = Extract<HelpResult, { ok: true }>;

/** "Explain this script" and "Fix it" (Requirement 33). The AI is optional; nothing changes unless the person accepts a fix. */
export function ScriptHelpWindow({ ws, req }: { ws: Workspace; req: ScriptHelpRequest }) {
  const explain = req.kind === "explain";
  const status = useStatus();
  const [adult, setAdult] = useState(isAdultConfirmed());
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const running = stage !== "";
  const blocked = unavailableText(status);
  const name = ws.runner!.describe(req.ref);

  const close = () => {
    ctl.current?.abort();
    ws.panels.help = null;
    ws.emit();
  };

  async function go() {
    confirmAdult();
    setError("");
    setAnswer(null);
    ctl.current = new AbortController();
    const res = await runScriptHelp({ kind: req.kind, ref: req.ref, script: req.script, problem: req.problem, stack: ws.stack!, onStage: (s: string) => (setStage(s), ws.setAiStage(s)), signal: ctl.current.signal });
    setStage("");
    ws.setAiStage("");
    if (!res.ok) return res.code === "cancelled" ? undefined : setError(res.message);
    setAnswer(res);
  }

  // one undoable step; the editor for this script closes so it can't show the old text
  function applyFix(script: string, summary: string) {
    ws.panels.help = null;
    ws.panels.script = null;
    ws.saveScript(req.ref, script);
    ws.alert("Script fixed", `${summary ? summary + "\n\n" : ""}You can undo this with Edit > Undo.`);
  }

  return (
    <Window title={explain ? `Explain the script of ${name}` : `Fix the script of ${name}`} onClose={close} width={560} x={Math.max(10, window.innerWidth / 2 - 280)} y={60}>
      {blocked ? (
        <p role="status">{blocked}</p>
      ) : (
        <>
          <p>{explain ? "The AI will read this script and explain it in a few plain sentences." : "The AI will look for the mistake and suggest a corrected script. Stackyard checks the new script before it shows it to you, and nothing changes unless you accept."}</p>
          {!explain && req.problem && <p className="hint">The problem: {req.problem}</p>}
          {!isAdultConfirmed() && (
            <label className="row">
              <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
              <span>I am 18 or older. (The AI helper is for adults. Everything else in Stackyard is for everyone.)</span>
            </label>
          )}
          <p className="hint">{explain ? "The script is sent to the AI service." : "The script and the cards and scripts of your stack (not the pictures) are sent to the AI service."}{status?.mode === "free" ? " Please don't keep private information in them. The free service may use what it receives to improve its products." : ""}</p>
        </>
      )}
      {running && <p role="status" aria-live="polite" className="busy">{stage}...</p>}
      {error && <p role="alert">{error}</p>}
      {answer?.kind === "explanation" && <p role="status" style={{ whiteSpace: "pre-wrap" }}>{answer.explanation}</p>}
      {answer?.kind === "fix" && (
        <>
          {answer.summary && <p role="status">{answer.summary}</p>}
          <div className="diff">
            <div><strong>Now</strong><pre>{req.script.trim() === "" ? "(empty)" : req.script}</pre></div>
            <div><strong>Fixed</strong><pre>{answer.script}</pre></div>
          </div>
        </>
      )}
      <div className="win-actions">
        <button className="push" onClick={close}>{running ? "Cancel" : answer?.kind === "fix" ? "No thanks" : "Close"}</button>
        {!blocked && answer?.kind === "fix" && <button className="push default" onClick={() => applyFix(answer.script, answer.summary)}>Use this fix</button>}
        {!blocked && !answer && <button className="push default" disabled={running || !(adult || isAdultConfirmed())} onClick={() => void go()}>{explain ? "Explain it" : "Fix it"}</button>}
      </div>
    </Window>
  );
}
