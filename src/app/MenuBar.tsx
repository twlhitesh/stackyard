import { AnimatePresence, m } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { downloadStackFile } from "../export";
import { Mark } from "./Brand";
import { Capsule } from "./Capsule";
import { navigate } from "./route";
import type { Workspace } from "./store";

export interface Item {
  label: string;
  onSelect?: () => void;
  disabled?: boolean;
  shortcut?: string;
  checked?: boolean;
  sep?: boolean;
}

const MENU_SPRING = { type: "spring", bounce: 0.1, visualDuration: 0.28 } as const;

function Menu({ title, label, items, openMenu, setOpenMenu, index, count, className }: { title: ReactNode; label?: string; items: Item[]; openMenu: number; setOpenMenu: (i: number) => void; index: number; count: number; className?: string }) {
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
    <div className={className ? `menu ${className}` : "menu"}>
      <button
        ref={btn}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        // the press is felt on pointer-down, not on release
        onPointerDown={(e) => e.button === 0 && setOpenMenu(open ? -1 : index)}
        onClick={(e) => e.detail === 0 && setOpenMenu(open ? -1 : index)}
        onMouseEnter={() => openMenu >= 0 && setOpenMenu(index)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setOpenMenu(index));
          if (e.key === "ArrowRight") (e.preventDefault(), setOpenMenu((index + 1) % count));
          if (e.key === "ArrowLeft") (e.preventDefault(), setOpenMenu((index - 1 + count) % count));
        }}
      >
        {title}
      </button>
      <AnimatePresence>
        {open && (
          <m.ul
            className="menu-list"
            role="menu"
            ref={list}
            // grows out of its own button and goes back into it
            style={{ transformOrigin: "0% 0%" }}
            initial={{ opacity: 0, scale: 0.94, y: -4, filter: "blur(4px)" }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.96, y: -3, transition: { duration: 0.1 } }}
            transition={MENU_SPRING}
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
          </m.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/** On a phone the menus do not fit beside the notch, so they open as one sheet under the bar. */
function MenuSheet({ menus, onClose }: { menus: [string, Item[]][]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest(".sheet-btn")) onClose();
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [onClose]);
  return (
    <m.div
      ref={ref}
      className="menu-sheet"
      role="menu"
      style={{ transformOrigin: "100% 0%" }}
      initial={{ opacity: 0, scale: 0.96, y: -8, filter: "blur(6px)" }}
      animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, scale: 0.98, y: -6, transition: { duration: 0.12 } }}
      transition={{ type: "spring", bounce: 0.1, visualDuration: 0.34 }}
    >
      {menus.map(([title, items]) => (
        <section key={title}>
          <h2>{title}</h2>
          {items.filter((it) => !it.sep).map((it) => (
            <button
              key={it.label}
              role="menuitem"
              disabled={it.disabled}
              onClick={() => {
                onClose();
                it.onSelect?.();
              }}
            >
              {it.checked !== undefined ? (it.checked ? "\u2713 " : "") : ""}
              {it.label}
            </button>
          ))}
        </section>
      ))}
    </m.div>
  );
}

export function MenuBar({ ws }: { ws: Workspace }) {
  const [openMenu, setOpenMenu] = useState(-1);
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    if (openMenu < 0) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".menu")) setOpenMenu(-1);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [openMenu]);

  const has = !!ws.stack;
  const exportFile = () => {
    if (!ws.stack) return;
    ws.track({ kind: "export" });
    void downloadStackFile(ws.stack).then(() => ws.flash("saved", "Saved as one HTML file"), () => ws.alert("Export failed", "The file couldn't be built. Try again."));
  };
  const author = ws.mode === "author";
  const sel = ws.selection;
  const open = (p: Partial<typeof ws.panels>) => () => {
    Object.assign(ws.panels, p);
    ws.emit();
  };

  // the Stackyard menu: what the Apple menu was on the machines this is modelled on
  const brand: Item[] = [
    { label: "About Stackyard", onSelect: () => ws.alert("About Stackyard", "Stackyard brings back the idea of HyperCard: stacks of cards you can read, change and keep. The scripts are plain HyperTalk, and they run in Stackyard's own interpreter.\n\nInspired by HyperCard and its creator, Bill Atkinson (1951\u20132025). Apple has no connection to Stackyard.") },
    { label: "Eject disc (back to the desk)", disabled: !has, onSelect: () => ws.goHome() },
    { sep: true, label: "" },
    { label: "Back to the website", onSelect: () => navigate("/") },
  ];
  const file: Item[] = [
    { label: "New blank stack", onSelect: () => void ws.startBlank() },
    { label: "Stacks...", onSelect: open({ library: true }), shortcut: "Ctrl+O" },
    { label: "Export as one file", disabled: !has, onSelect: exportFile },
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
    { label: "Make a stack with AI...", onSelect: () => ws.openAi("create") },
    { label: "Change this stack with AI...", disabled: !has, onSelect: open({ ai: "change" }) },
    { sep: true, label: "" },
    { label: "I have an access code...", onSelect: open({ judge: true }) },
    { label: "How the AI is doing...", onSelect: open({ stats: true }) },
  ];
  const help: Item[] = [
    { label: "Take the tour", onSelect: () => ws.startTour() },
    { label: "HyperTalk reference...", onSelect: open({ reference: { query: "" } }), shortcut: "F1" },
  ];
  const menus: [string, Item[]][] = [["File", file], ["Edit", edit], ["Go", go], ["Tools", tools], ["Object", object], ["AI", ai], ["Help", help]];
  // index 0 is the Stackyard menu; the rest follow
  const count = menus.length + 1;

  return (
    <nav className="menubar" aria-label="Menu bar" onKeyDown={(e) => e.key === "Escape" && (setOpenMenu(-1), setSheet(false))}>
      <div className="menus">
        <Menu className="brand-menu" title={<Mark size={20} />} label="Stackyard menu" items={brand} openMenu={openMenu} setOpenMenu={setOpenMenu} index={0} count={count} />
        {menus.map(([t, items], i) => (
          <Menu key={t} className="text-menu" title={t} items={items} openMenu={openMenu} setOpenMenu={setOpenMenu} index={i + 1} count={count} />
        ))}
      </div>
      <Capsule ws={ws} />
      <span className="bar-right">
        {has && !ws.player && (
          <span className="seg mode-seg" role="group" aria-label="Mode">
            <button aria-pressed={!author} onClick={() => ((ws.mode = "browse"), (ws.selection = null), ws.emit())}>Browse</button>
            <button aria-pressed={author} onClick={() => ((ws.mode = "author"), ws.emit())}>Author</button>
          </span>
        )}
        {has && !ws.player && <button className="bar-btn bar-eject" onClick={() => ws.goHome()} title="Take the disc out and go back to the desk"><i aria-hidden="true" />Eject</button>}
        {has && !ws.player && <button className="bar-btn" onClick={exportFile}>Export</button>}
        <button className="sheet-btn" aria-expanded={sheet} onClick={() => setSheet((s) => !s)}>Menu</button>
      </span>
      <AnimatePresence>
        {sheet && <MenuSheet key="sheet" menus={[["Stackyard", brand], ...menus]} onClose={() => setSheet(false)} />}
      </AnimatePresence>
    </nav>
  );
}
