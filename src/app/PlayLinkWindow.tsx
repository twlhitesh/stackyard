import { useEffect, useRef, useState } from "react";
import { createPlayLink, type PlayLinkResult } from "../export/playLink";
import type { Workspace } from "./store";
import { Window } from "./Window";

/** File > Share a play link: makes the link, or says in plain words why it can't (Requirement 32). */
export function PlayLinkWindow({ ws }: { ws: Workspace }) {
  const [result, setResult] = useState<PlayLinkResult | null>(null);
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const close = () => {
    ws.panels.share = false;
    ws.emit();
  };

  useEffect(() => {
    let live = true;
    void createPlayLink(ws.stack!, location.origin + location.pathname).then((r) => live && setResult(r));
    return () => {
      live = false;
    };
  }, [ws]);

  const copy = async () => {
    field.current?.select();
    try {
      await navigator.clipboard.writeText((result as { url: string }).url);
      setCopied(true);
    } catch {
      setCopied(false); // the link stays selected, so Ctrl+C works
    }
  };

  return (
    <Window title="Share a play link" onClose={close} width={520} x={Math.max(10, window.innerWidth / 2 - 260)} y={80}>
      {result === null && <p role="status">Making the link...</p>}
      {result?.ok === false && <p role="alert">{result.message}</p>}
      {result?.ok && (
        <>
          <p>Anyone who opens this link can play the stack. It needs no account and no AI. The stack travels inside the link and is never sent to a server.</p>
          <input ref={field} className="txt" readOnly aria-label="Play link" value={result.url} onFocus={(e) => e.currentTarget.select()} />
          <p className="hint">{result.chars.toLocaleString("en-US")} of 8,000 characters used. Later changes to your stack are not in this link, so make a new one after you change it.</p>
          {copied && <p role="status">Copied.</p>}
        </>
      )}
      <div className="win-actions">
        <button className="push" onClick={close}>Close</button>
        {result?.ok && <button className="push default" onClick={() => void copy()}>Copy the link</button>}
      </div>
    </Window>
  );
}
