import type { CSSProperties, PointerEvent as RPointerEvent } from "react";
import type { Button, Field, ObjectRef, Part, Rect } from "../model/types";
import type { Workspace } from "./store";

export type DragMode = "move" | "se" | "e" | "s";

interface Props {
  ws: Workspace;
  part: Part;
  layer: "card" | "background";
  owner: number;
  rect: Rect;
  text: string;
  selected: boolean;
  onAuthorDown: (e: RPointerEvent, part: Part, mode: DragMode) => void;
}

function textStyle(p: Part): CSSProperties {
  const s = p.textStyle;
  return { fontSize: p.textSize, fontWeight: s.includes("bold") ? 700 : 400, fontStyle: s.includes("italic") ? "italic" : "normal", textDecoration: s.includes("underline") ? "underline" : "none" };
}

export function PartView({ ws, part, layer, owner, rect, text, selected, onAuthorDown }: Props) {
  const ref: ObjectRef = { type: "part", id: part.id, layer, owner };
  const author = ws.mode === "author";
  const changed = ws.changedParts.has(part.id);
  const found = ws.findMatch?.partId === part.id && ws.findMatch.cardId === ws.cardId;
  const style: CSSProperties = { left: rect.x, top: rect.y, width: rect.w, height: rect.h, ...textStyle(part) };
  const cls = ["part", !part.visible && !author ? "hidden" : "", part.script.trim() ? "has-script" : "", selected ? "selected" : "", changed ? "changed" : "", found ? "found" : ""].filter(Boolean).join(" ");
  const label = part.name || `${part.kind} ${part.id}`;
  const opensScript = (e: RPointerEvent | React.MouseEvent) => (e.ctrlKey || e.metaKey) && e.altKey;

  const common = {
    style: author && !part.visible ? { ...style, opacity: 0.4 } : style,
    "data-part": part.id,
  };
  const authorProps = author
    ? { tabIndex: 0, onPointerDown: (e: RPointerEvent) => onAuthorDown(e, part, "move"), onFocus: () => { if (ws.selection !== part.id) { ws.selection = part.id; ws.emit(); } }, onDoubleClick: () => { ws.panels.info = part.id; ws.emit(); } }
    : {};
  const handles = author && selected ? (
    <>
      <span className="handle se" onPointerDown={(e) => onAuthorDown(e, part, "se")} />
      <span className="handle e" onPointerDown={(e) => onAuthorDown(e, part, "e")} />
      <span className="handle s" onPointerDown={(e) => onAuthorDown(e, part, "s")} />
    </>
  ) : null;

  if (part.kind === "graphic") {
    return (
      <div className={`${cls} gfx ${part.shape}`} {...common} aria-hidden={!author} {...authorProps}>
        {handles}
      </div>
    );
  }

  if (part.kind === "button") {
    const b = part as Button;
    const press = async (e: RPointerEvent) => {
      if (author) return;
      if (opensScript(e)) {
        ws.panels.script = { ref };
        ws.emit();
        return;
      }
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      await ws.send("mouseDown", ref);
    };
    const release = async (e: RPointerEvent) => {
      if (author || opensScript(e)) return;
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      await clicked();
    };
    const clicked = async () => {
      if (b.autoHilite && (b.style === "checkBox" || b.style === "radioButton")) {
        b.hilite = b.style === "checkBox" ? !b.hilite : true;
        if (b.style === "radioButton") {
          const list = layer === "card" ? ws.card!.parts : ws.stack!.backgrounds.find((x) => x.id === owner)!.parts;
          for (const o of list) if (o.kind === "button" && o.style === "radioButton" && o.family === b.family && o.id !== b.id) o.hilite = false;
        }
        ws.dirty();
      }
      await ws.send("mouseUp", ref);
    };
    return (
      <button
        type="button"
        className={`${cls} btn ${b.style} ${b.hilite ? "hilite" : ""}`}
        {...common}
        disabled={!b.enabled && !author}
        aria-label={label}
        aria-pressed={b.style === "checkBox" || b.style === "radioButton" ? b.hilite : undefined}
        onPointerDown={author ? authorProps.onPointerDown : press}
        onPointerUp={release}
        onPointerEnter={(e) => !author && e.pointerType === "mouse" && void ws.send("mouseEnter", ref)}
        onPointerLeave={(e) => !author && e.pointerType === "mouse" && void ws.send("mouseLeave", ref)}
        onClick={(e) => {
          if (!author && e.detail === 0) void ws.send("mouseDown", ref).then(clicked); // keyboard: Enter or Space
        }}
        tabIndex={0}
        onFocus={authorProps.onFocus}
        onDoubleClick={authorProps.onDoubleClick}
      >
        {b.showName ? b.name : ""}
        {handles}
      </button>
    );
  }

  const f = part as Field;
  if (!f.lockText || author) {
    return (
      <div className={`${cls} fld ${f.style}`} {...common} style={{ ...common.style, padding: 0, overflow: "visible" }} {...(author ? authorProps : {})}>
        <textarea
          className={`fld ${f.style}`}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", ...textStyle(part) }}
          aria-label={label}
          value={text}
          readOnly={author}
          tabIndex={author ? -1 : 0}
          onFocus={() => !author && void ws.send("openField", ref)}
          onBlur={() => !author && void ws.send("closeField", ref)}
          onChange={(e) => {
            ws.typeInField(part.id, e.target.value);
            ws.dirty();
          }}
          onKeyDown={(e) => e.key === "Enter" && !author && void ws.send("returnInField", ref)}
        />
        {handles}
      </div>
    );
  }
  const m = found ? ws.findMatch! : null;
  return (
    <div className={`${cls} fld ${f.style}`} {...common} role="group" aria-label={label} onPointerDown={(e) => (opensScript(e) ? ((ws.panels.script = { ref }), ws.emit()) : void ws.send("mouseDown", ref))} onPointerUp={() => void ws.send("mouseUp", ref)}>
      {m ? (
        <>
          {text.slice(0, m.start)}
          <mark>{text.slice(m.start, m.end)}</mark>
          {text.slice(m.end)}
        </>
      ) : (
        text
      )}
    </div>
  );
}
