import { useState } from "react";
import type { Workspace } from "./store";
import { Window } from "./Window";

export function CardOverview({ ws }: { ws: Workspace }) {
  const cards = ws.stack!.cards;
  const [name, setName] = useState("");
  const current = cards.find((c) => c.id === ws.cardId);
  const close = () => {
    ws.panels.cards = false;
    ws.emit();
  };
  return (
    <Window title="Cards" onClose={close} width={380} x={Math.max(10, window.innerWidth - 400)} y={60}>
      <ul className="list" aria-label="Cards in this stack">
        {cards.map((c, i) => (
          <li key={c.id}>
            <button aria-selected={c.id === ws.cardId} onClick={() => ws.goToCard(c.id)}>
              {i + 1}. {c.name || "(no name)"}
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        <input className="txt" aria-label="Rename this card" placeholder="Name for this card" value={name || current?.name || ""} onChange={(e) => setName(e.target.value)} maxLength={100} />
        <button className="push" onClick={() => ws.renameCard(ws.cardId, name || current?.name || "")}>Rename</button>
      </div>
      <div className="win-actions">
        <button className="push" disabled={ws.mode !== "author"} onClick={() => ws.moveCard(ws.cardId, -1)}>Move up</button>
        <button className="push" disabled={ws.mode !== "author"} onClick={() => ws.moveCard(ws.cardId, 1)}>Move down</button>
        <button className="push" disabled={ws.mode !== "author"} onClick={() => ws.duplicateCard(ws.cardId)}>Duplicate</button>
        <button className="push" disabled={ws.mode !== "author"} onClick={() => ws.addCard(false)}>New card</button>
      </div>
      {ws.mode !== "author" && <p className="hint">Switch to Author in the Tools menu to add, move and duplicate cards.</p>}
    </Window>
  );
}
