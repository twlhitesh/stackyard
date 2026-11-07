// Shows one script read-only. Used by the Stack_Player in exported files and behind play links.

import { Window } from "../app/Window";
import { ws } from "../app/store";

export function ScriptViewer({ hint }: { hint: string }) {
  const s = ws.panels.script!;
  const text = ws.runner!.scriptOf(s.ref);
  const close = () => {
    ws.panels.script = null;
    ws.emit();
  };
  return (
    <Window title={`Script of ${ws.runner!.describe(s.ref)} (read only)`} onClose={close} width={520}>
      <textarea className="txt" style={{ fontFamily: "VT323, monospace", fontSize: 18, minHeight: 220, whiteSpace: "pre" }} readOnly value={text || "-- This object has no script."} aria-label="Script, read only" />
      <p className="hint">{hint}</p>
    </Window>
  );
}
