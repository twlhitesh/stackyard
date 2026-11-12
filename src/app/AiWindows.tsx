import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEntry } from "../ai/changes";
import { confirmAdult, getJudgeCode, isAdultConfirmed, runGeneration, setJudgeCode } from "../ai/client";
import { unavailableText, useStatus } from "./aiStatus";
import type { Workspace } from "./store";
import { BuildSkeleton } from "./BuildSkeleton";
import { coverageLine } from "../validator/dryRun";
import { Window } from "./Window";

const EXAMPLES = ["A haunted lighthouse: click the lamp, the door and the boat to hear the keeper's story", "A flashcard quiz about the planets with a score", "A choose-your-own-adventure about a lost robot in a junkyard", "A tiny bakery menu that adds up an order"];
const CHANGE_EXAMPLES = ["Add a score counter", "Add a Home button to every card", "Add a new card with a thank-you message", "Make all the buttons bigger"];

function Prompt({ ws, mode }: { ws: Workspace; mode: "create" | "change" }) {
  const status = useStatus();
  const [text, setText] = useState(ws.aiDraft);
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

  // the home page's Build it starts the build straight away (once the 18+ box was ticked before)
  useEffect(() => {
    if (!ws.aiAutostart) return;
    ws.aiAutostart = false;
    if (adult && valid && !blocked) ((pendingStart.current = false), void go());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build it from the home page waits for the 18+ box on the very first use; ticking it then starts the build
  const pendingStart = useRef(ws.aiAutostart);

  async function go(ok = adult) {
    if (!ok) return;
    confirmAdult();
    setError("");
    ctl.current = new AbortController();
    const res = await runGeneration({ mode, text: text.trim(), stack: mode === "change" ? ws.stack! : undefined, onStage: (s: string) => (setStage(s), ws.setAiStage(s)), signal: ctl.current.signal });
    setStage("");
    ws.setAiStage("");
    if (!res.ok) return res.code === "cancelled" ? undefined : setError(res.message);
    if (res.kind === "stack") {
      ws.panels.ai = null;
      const what = `${res.stack.cards.length} card${res.stack.cards.length === 1 ? "" : "s"}${res.pictures ? ` and ${res.pictures} picture${res.pictures === 1 ? "" : "s"}` : ""}`;
      // the new stack is burned onto a disc and left on the desk: you put it in the drive yourself
      if (ws.burnDisc(res.stack)) {
        ws.flash("built", `Burned ${what} onto a new disc. ${coverageLine(res.coverage)} Put it in the drive to play.`.trim(), 4200);
        return;
      }
      await ws.openStack(res.stack, null);
      ws.flash("built", `Built ${what}. ${coverageLine(res.coverage)}`.trim(), 3600);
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
    ws.flash("built", `Changed ${r.entries.length} thing${r.entries.length === 1 ? "" : "s"}. You can undo it.`, 3600);
  }

  return (
    <Window title={mode === "create" ? "Make a stack with AI" : "Change this stack with AI"} onClose={close} width={520} x={Math.max(10, window.innerWidth / 2 - 260)} y={68}>
      {running && <BuildSkeleton stage={stage} />}
      {blocked ? (
        <p role="status">{blocked}</p>
      ) : running ? null : (
        <>
          <label>
            <span>{mode === "create" ? "Say what you want the app to do." : "Say what to change."}</span>
            <textarea className="txt" rows={5} value={text} maxLength={2000} disabled={running} onChange={(e) => setText(e.target.value)} placeholder={mode === "create" ? EXAMPLES[0] : CHANGE_EXAMPLES[0]} />
          </label>
          <div className="hint">{text.trim().length} of 2,000 characters{text.trim().length > 0 && !valid && text.trim().length < min ? `. Write at least ${min}.` : ""}</div>
          <div className="ai-ideas" role="group" aria-label="Ideas to try">
            {(mode === "create" ? EXAMPLES : CHANGE_EXAMPLES).map((ex) => (
              <button key={ex} className="chip" disabled={running} onClick={() => setText(ex)}>{ex}</button>
            ))}
          </div>
          {free && <p className="hint">Don't type anything private.</p>}
          <p className="hint">The AI writes HyperTalk and draws a picture for each card. Stackyard presses every button on a copy before you see anything, and you can read every script. A build takes about a minute.</p>
          {!isAdultConfirmed() && (
            <label className={`ai-age${pendingStart.current ? " waiting" : ""}`}>
              <input type="checkbox" checked={adult} onChange={(e) => (setAdult(e.target.checked), e.target.checked && pendingStart.current && valid && !blocked && ((pendingStart.current = false), void go(true)))} />
              <span>{pendingStart.current ? <strong>Tick this and I'll start building. </strong> : null}I'm 18 or older. The AI is for adults; the rest of Stackyard is for everyone.</span>
            </label>
          )}        </>
      )}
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
    <Window title="What the AI changed" onClose={close} width={360} dock="right" className="changes-win">
      {r.summary && <p>{r.summary}</p>}
      <p className="hint">Changed parts are outlined on the card, which still works while this window is open. Edit &gt; Undo reverses the whole change.</p>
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
      <p>Enter your access code, for example the one in the Kiroween judging form. It lifts the daily limit for this browser session.</p>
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
          <p className="hint">Totals for the last 7 days. Prompts, stacks and personal details are not stored, only these counts.</p>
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
    <AnimatePresence>
      {p.ai && (p.ai === "create" || ws.stack) && <Prompt key={`ai:${p.ai}`} ws={ws} mode={p.ai} />}
      {p.changes && <ChangesWindow key="changes" ws={ws} />}
      {p.judge && <JudgeWindow key="judge" ws={ws} />}
      {p.stats && <StatsWindow key="stats" ws={ws} />}
    </AnimatePresence>
  );
}
