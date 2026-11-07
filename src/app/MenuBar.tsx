import { useEffect, useRef, useState } from "react";
import { downloadStackFile } from "../export";
import type { Workspace } from "./store";

export interface Item {
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  shortcut?: string;
  checked?: boolean;
  sep?: boolean;
}

function Menu({ title, items, openMenu, setOpenMenu, index, count }: { title: string; items: Item[]; openMenu: number; setOpenMenu: (i: number) => void; index: number; count: number }) {
  const open = openMenu === index;
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }, [open]);
  const move = (d: number) => {
    const bs = [...(list.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    const i = bs.indexOf(document.activeElement as HTMLElement);
    bs[(i + d + bs.length) % bs.length]?.focus();
  };
  return (
    <div className="menu">
      <button
        ref={btn}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpenMenu(open ? -1 : index)}
        onMouseEnter={() => openMenu >= 0 && setOpenMenu(index)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setOpenMenu(index));
          if (e.key === "ArrowRight") (e.preventDefault(), setOpenMenu((index + 1) % count));
          if (e.key === "ArrowLeft") (e.preventDefault(), setOpenMenu((index - 1 + count) % count));
        }}
      >
        {title}
      </button>
      {open && (
        <ul
          className="menu-list"
          role="menu"
          ref={list}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") (e.preventDefault(), move(1));
            else if (e.key === "ArrowUp") (e.preventDefault(), move(-1));
            else if (e.key === "ArrowRight") (e.preventDefault(), setOpenMenu((index + 1) % count));
            else if (e.key === "ArrowLeft") (e.preventDefault(), setOpenMenu((index - 1 + count) % count));
            else if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), setOpenMenu(-1), btn.current?.focus());
          }}
        >
          {items.map((it, i) =>
            it.sep ? (
              <hr key={i} />
            ) : (
              <li key={i} role="none">
                <button
                  role={it.checked !== undefined ? "menuitemcheckbox" : "menuitem"}
                  aria-checked={it.checked}
                  disabled={it.disabled}
                  onClick={() => {
                    setOpenMenu(-1);
                    it.onSelect?.();
                  }}
                >
                  <span>{it.checked !== undefined ? (it.checked ? "\u2713 " : "\u00a0\u00a0 ") : ""}{it.label}</span>
                  {it.shortcut && <span className="shortcut">{it.shortcut}</span>}
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}

export function MenuBar({ ws }: { ws: Workspace }) {
  const [openMenu, setOpenMenu] = useState(-1);
  useEffect(() => {
    if (openMenu < 0) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".menu")) setOpenMenu(-1);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [openMenu]);

  const has = !!ws.stack;
  const author = ws.mode === "author";
  const sel = ws.selection;
  const open = (p: Partial<typeof ws.panels>) => () => {
    Object.assign(ws.panels, p);
    ws.emit();
  };

  const file: Item[] = [
    { label: "Stacks...", onSelect: open({ library: true }), shortcut: "Ctrl+O" },
    { label: "Export as one file", disabled: !has, onSelect: () => ws.stack && void downloadStackFile(ws.stack).catch(() => ws.alert("Export failed", "I couldn't build the file. Please try again.")) },
    { label: "Share a play link...", disabled: !has, onSelect: open({ share: true }) },
    { sep: true, label: "" },
    { label: "Stack info...", disabled: !has, onSelect: open({ info: -3 }) },
  ];
  const edit: Item[] = [
    { label: "Undo", disabled: !ws.canUndo, onSelect: () => ws.undo(), shortcut: "Ctrl+Z" },
    { label: "Redo", disabled: !ws.canRedo, onSelect: () => ws.redo(), shortcut: "Ctrl+Shift+Z" },
    { sep: true, label: "" },
    { label: "Duplicate part", disabled: !author || sel === null, onSelect: () => sel !== null && ws.duplicatePart(sel), shortcut: "Ctrl+D" },
    { label: "Delete part", disabled: !author || sel === null, onSelect: () => sel !== null && ws.deletePart(sel), shortcut: "Delete" },
  ];
  const go: Item[] = [
    { label: "Next card", disabled: !has, onSelect: () => void ws.goRelative("next"), shortcut: "\u2192" },
    { label: "Previous card", disabled: !has, onSelect: () => void ws.goRelative("prev"), shortcut: "\u2190" },
    { label: "First card", disabled: !has, onSelect: () => void ws.goRelative("first") },
    { label: "Last card", disabled: !has, onSelect: () => void ws.goRelative("last") },
    { sep: true, label: "" },
    { label: "Card overview...", disabled: !has, onSelect: open({ cards: true }) },
  ];
  const tools: Item[] = [
    { label: "Browse", checked: !author, disabled: !has, onSelect: () => ((ws.mode = "browse"), (ws.selection = null), ws.emit()) },
    { label: "Author", checked: author, disabled: !has, onSelect: () => ((ws.mode = "author"), ws.emit()), shortcut: "Ctrl+Shift+E" },
    { sep: true, label: "" },
    { label: "Show scripts", checked: ws.showScripts, disabled: !has, onSelect: () => ((ws.showScripts = !ws.showScripts), ws.emit()) },
    { label: "Message", disabled: !has, onSelect: open({ msgbox: true }), shortcut: "Ctrl+M" },
    { label: "Stop the script", disabled: !has, onSelect: () => ws.stop(), shortcut: "Ctrl+." },
    { sep: true, label: "" },
    { label: "Visual effects", checked: ws.settings.effects, onSelect: () => ws.setSettings({ effects: !ws.settings.effects }) },
    { label: "Sound", checked: ws.settings.sound, onSelect: () => ws.setSettings({ sound: !ws.settings.sound }) },
  ];
  const object: Item[] = [
    { label: "New button", disabled: !author, onSelect: () => ws.addPart("button", 200, 140) },
    { label: "New field", disabled: !author, onSelect: () => ws.addPart("field", 180, 120) },
    { label: "New graphic", disabled: !author, onSelect: () => ws.addPart("graphic", 200, 120) },
    { label: "Part info...", disabled: !author || sel === null, onSelect: () => sel !== null && open({ info: sel })() },
    { label: "Bring to front", disabled: !author || sel === null, onSelect: () => sel !== null && ws.movePartLayer(sel, "front") },
    { label: "Send to back", disabled: !author || sel === null, onSelect: () => sel !== null && ws.movePartLayer(sel, "back") },
    { sep: true, label: "" },
    { label: "Edit the background", checked: ws.bgEditing, disabled: !author, onSelect: () => ((ws.bgEditing = !ws.bgEditing), (ws.selection = null), ws.emit()) },
    { label: "Card info...", disabled: !has, onSelect: open({ info: -1 }) },
    { label: "Background info...", disabled: !has, onSelect: open({ info: -2 }) },
    { sep: true, label: "" },
    { label: "New card", disabled: !author, onSelect: () => ws.addCard(false) },
    { label: "New card with a new background", disabled: !author, onSelect: () => ws.addCard(true) },
    { label: "Duplicate card", disabled: !author, onSelect: () => ws.duplicateCard(ws.cardId) },
    { label: "Delete card", disabled: !author, onSelect: () => ws.confirm("Delete this card and everything on it?", "Delete", () => { const m = ws.deleteCard(ws.cardId); if (m) ws.alert("Can't delete", m); }) },
  ];
  const ai: Item[] = [
    { label: "Make a stack with AI...", onSelect: open({ ai: "create" }) },
    { label: "Change this stack with AI...", disabled: !has, onSelect: open({ ai: "change" }) },
    { sep: true, label: "" },
    { label: "I have an access code...", onSelect: open({ judge: true }) },
    { label: "How the AI is doing...", onSelect: open({ stats: true }) },
  ];
  const help: Item[] = [
    { label: "HyperTalk reference...", onSelect: open({ reference: { query: "" } }), shortcut: "F1" },
    { label: "About Stackyard", onSelect: () => ws.alert("About Stackyard", "Stackyard brings back the idea of HyperCard: stacks of cards you can read, change and keep. The scripts are plain HyperTalk, and they run in Stackyard's own interpreter.\n\nInspired by HyperCard and its creator, Bill Atkinson (1951-2025). Stackyard is not made by or connected to Apple.") },
  ];
  const menus: [string, Item[]][] = [["File", file], ["Edit", edit], ["Go", go], ["Tools", tools], ["Object", object], ["AI", ai], ["Help", help]];

  return (
    <nav className="menubar" aria-label="Menu bar" onKeyDown={(e) => e.key === "Escape" && setOpenMenu(-1)}>
      <span className="brand">Stackyard</span>
      {menus.map(([t, items], i) => (
        <Menu key={t} title={t} items={items} openMenu={openMenu} setOpenMenu={setOpenMenu} index={i} count={menus.length} />
      ))}
      <span className="spacer" />
      <span className="status" aria-live="polite">
        {ws.busy && <span className="busy">Working... <button className="push" onClick={() => ws.stop()}>Stop</button></span>}
        {has && <span>{ws.stack!.name}</span>}
        {has && <span>{ws.saved === "saved" ? "Saved" : ws.saved === "saving" ? "Saving..." : "Not saved"}</span>}
        {has && <span>{author ? "Author" : "Browse"}</span>}
      </span>
    </nav>
  );
}
