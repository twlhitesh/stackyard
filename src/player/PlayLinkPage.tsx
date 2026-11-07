// The page a play link opens: the Stack_Player, with no AI and no editing tools.
// The stack in the address is untrusted, so it is checked (schema, then Validator) before it runs.

import { useEffect, useState } from "react";
import "./player.css";
import { CardView } from "../app/CardView";
import { Dialogs } from "../app/Dialogs";
import { ws, useWorkspace } from "../app/store";
import { downloadStackFile } from "../export";
import { readPlayLink } from "../export/playLink";
import { ScriptViewer } from "./ScriptViewer";

type State = { status: "loading" } | { status: "ready" } | { status: "refused"; message: string };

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
        <button className="push" onClick={() => void downloadStackFile(w.stack!).catch(() => w.alert("Save failed", "I couldn't build the file. Please try again."))}>Save as a file</button>
      </div>
      <div className="player-main">
        <CardView ws={w} />
      </div>
      {w.panels.script && <ScriptViewer hint="This stack came from a play link. Save it as a file, then import the file into Stackyard to change it." />}
      <Dialogs ws={w} />
    </>
  );
}

export function PlayLinkPage({ hash }: { hash: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    let live = true;
    void readPlayLink(hash).then((r) => {
      if (!live) return;
      if (!r.ok) return setState({ status: "refused", message: r.error });
      ws.player = true;
      document.title = r.stack.name;
      setState({ status: "ready" });
      void ws.openStack(r.stack, "player");
    });
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ".") (e.preventDefault(), ws.stop());
    };
    window.addEventListener("keydown", onKey);
    return () => {
      live = false;
      window.removeEventListener("keydown", onKey);
    };
  }, [hash]);

  if (state.status === "loading") return <p className="welcome" role="status">Opening the stack...</p>;
  if (state.status === "refused") {
    return (
      <div className="welcome" role="alert">
        <h1>This play link did not open</h1>
        <p>{state.message}</p>
        <p><a href={location.pathname}>Go to Stackyard</a></p>
      </div>
    );
  }
  return <Player />;
}
