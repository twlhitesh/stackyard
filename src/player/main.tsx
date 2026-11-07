// Entry point of the Stack_Player: runs inside an exported file. No editing, no AI, no network.

import { createRoot } from "react-dom/client";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/vt323/latin-400.css";
import "../app/styles.css";
import "./player.css";
import { CardView } from "../app/CardView";
import { Dialogs } from "../app/Dialogs";
import { embedStackJson, STACK_TAG_ID } from "../export/exportFile";
import { loadStackText } from "../model/schema";
import { Window } from "../app/Window";
import { ws, useWorkspace } from "../app/store";

ws.player = true;
// A copy of the file as it was delivered, for "Save a copy".
const pristine = "<!doctype html>\n" + document.documentElement.outerHTML;

function saveCopy() {
  const open = pristine.indexOf(`id="${STACK_TAG_ID}">`);
  const start = pristine.indexOf(">", open) + 1;
  const end = pristine.indexOf("</script>", start);
  if (open < 0 || end < 0 || !ws.stack) return;
  const html = pristine.slice(0, start) + embedStackJson(ws.stack) + pristine.slice(end);
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ws.stack.name.replace(/[\\/:*?"<>|]/g, "").trim() || "stack"} copy.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function ScriptViewer() {
  const s = ws.panels.script!;
  const text = ws.runner!.scriptOf(s.ref);
  const close = () => {
    ws.panels.script = null;
    ws.emit();
  };
  return (
    <Window title={`Script of ${ws.runner!.describe(s.ref)} (read only)`} onClose={close} width={520}>
      <textarea className="txt" style={{ fontFamily: "VT323, monospace", fontSize: 18, minHeight: 220, whiteSpace: "pre" }} readOnly value={text || "-- This object has no script."} aria-label="Script, read only" />
      <p className="hint">Want to change it? Import this file into Stackyard to edit it.</p>
    </Window>
  );
}

function Player() {
  const w = useWorkspace();
  if (!w.stack) return <p className="welcome">Loading...</p>;
  return (
    <>
      <div className="player-bar">
        <strong>{w.stack.name}</strong>
        <span className="spacer" />
        {w.busy && <button className="push" onClick={() => w.stop()}>Stop</button>}
        <button className="push" aria-pressed={w.showScripts} onClick={() => ((w.showScripts = !w.showScripts), w.emit())}>{w.showScripts ? "\u2713 " : ""}Show scripts</button>
        <button className="push" onClick={() => ((w.panels.msgbox = false), saveCopy())}>Save a copy</button>
      </div>
      <div className="player-main">
        <CardView ws={w} />
      </div>
      {w.panels.script && <ScriptViewer />}
      <Dialogs ws={w} />
    </>
  );
}

const tag = document.getElementById(STACK_TAG_ID);
const loaded = loadStackText(tag?.textContent ?? "");
const root = createRoot(document.getElementById("root")!);
if (loaded.ok) {
  root.render(<Player />);
  void ws.openStack(loaded.stack, "player");
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === ".") (e.preventDefault(), ws.stop());
  });
} else {
  root.render(<p className="welcome">This file's stack could not be opened: {loaded.error}</p>);
}
