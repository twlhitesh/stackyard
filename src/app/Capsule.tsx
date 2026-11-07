// The status capsule (Requirement 35): a small dark pill that hangs from the menu bar.
// Idle, it shows the stack and the card. It grows to show what is happening right now:
// an AI request, a running script (with Stop), a sound, a find, an undo or an error.

import { useEffect, useRef } from "react";
import { Icon, Pip, type Mood } from "./Sprite";
import type { Notice, Workspace } from "./store";

type View = { size: "compact" | "wide" | "tall"; tone: "calm" | "busy" | "good" | "bad" | "ai"; mood: Mood; icon?: "note" | "check" | "bang" | "moon"; title: string; detail?: string; live: string; stop?: boolean };

const NOTICE_ICON: Partial<Record<Notice["kind"], View["icon"]>> = { sound: "note", find: "check", undo: "check", saved: "check", error: "bang", mode: "moon" };

export function capsuleView(ws: Workspace): View {
  if (ws.aiStage) return { size: "tall", tone: "ai", mood: "think", title: "The AI is building", detail: ws.aiStage, live: ws.aiStage };
  if (ws.busy) return { size: "wide", tone: "busy", mood: "think", title: "Running a script", detail: "Ctrl+. stops it", live: "A script is running.", stop: true };
  const n = ws.notice;
  if (n) {
    const tone = n.kind === "error" ? "bad" : n.kind === "find" && n.text === "Not found" ? "bad" : n.kind === "card" ? "calm" : "good";
    const title = n.kind === "sound" ? `Playing "${n.text}"` : n.text;
    return { size: n.kind === "card" ? "compact" : "wide", tone, mood: n.kind === "error" ? "oops" : "happy", icon: NOTICE_ICON[n.kind], title, live: n.kind === "card" || n.kind === "sound" ? "" : title };
  }
  if (ws.saved === "unsaved-memory") return { size: "wide", tone: "bad", mood: "oops", icon: "bang", title: "Not saved in this browser", detail: "Export it to keep it", live: "This stack is not being saved. Export it to keep it." };
  if (!ws.stack) return { size: "compact", tone: "calm", mood: "sleep", title: "Stackyard", live: "" };
  const i = ws.stack.cards.findIndex((c) => c.id === ws.cardId);
  return { size: "compact", tone: "calm", mood: ws.mode === "author" ? "wave" : "happy", title: ws.stack.name, detail: `${i + 1} / ${ws.stack.cards.length}${ws.mode === "author" ? "  Author" : ""}`, live: "" };
}

export function Capsule({ ws }: { ws: Workspace }) {
  const v = capsuleView(ws);
  const lastMode = useRef(ws.mode);
  useEffect(() => {
    if (lastMode.current !== ws.mode && ws.stack) ws.flash("mode", ws.mode === "author" ? "Author mode: drag, add and edit" : "Browse mode: click and play", 1800);
    lastMode.current = ws.mode;
  }, [ws, ws.mode]);

  const saveDot = ws.stack && v.size === "compact" ? <span className={`save-dot ${ws.saved}`} title={ws.saved === "saved" ? "Saved" : "Saving"} aria-label={ws.saved === "saved" ? "Saved" : "Saving"} role="img" /> : null;
  const body = (
    <>
      {v.icon ? <Icon name={v.icon} scale={2} /> : <Pip mood={v.mood} scale={v.size === "tall" ? 2 : 1.5} />}
      <span className="capsule-text">
        <span className="capsule-title">{v.title}</span>
        {v.detail && <span className="capsule-detail">{v.detail}</span>}
      </span>
      {v.tone === "ai" && <span className="capsule-progress" aria-hidden="true"><span /></span>}
      {saveDot}
    </>
  );
  const idle = v.size === "compact" && !ws.notice && ws.stack;
  return (
    <div className="capsule" data-size={v.size} data-tone={v.tone}>
      <span className="sr-only" role="status" aria-live="polite">{v.live}</span>
      {idle ? (
        <button className="capsule-inner" onClick={() => ((ws.panels.cards = true), ws.emit())} aria-label={`${v.title}, card ${v.detail}. Show all cards`}>
          {body}
        </button>
      ) : (
        <div className="capsule-inner">
          {body}
          {v.stop && <button className="capsule-stop" onClick={() => ws.stop()}>Stop</button>}
        </div>
      )}
    </div>
  );
}
