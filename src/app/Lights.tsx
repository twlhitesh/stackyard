// The three window controls: red closes, yellow tucks the window into the dock, green makes it bigger.
// The glyphs appear when the pointer is over the group, the way people expect. A control that does nothing in
// a given window is drawn grey and disabled, so the three always sit in the same place.

export function Lights({ onClose, onMinimize, onZoom, zoomed = false, closeLabel = "Close" }: { onClose: () => void; onMinimize?: () => void; onZoom?: () => void; zoomed?: boolean; closeLabel?: string }) {
  return (
    <span className="lights" role="group" aria-label="Window controls">
      <button type="button" className="light close" onClick={onClose} aria-label={closeLabel}>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.6 3.6l4.8 4.8M8.4 3.6L3.6 8.4" /></svg>
      </button>
      <button type="button" className="light min" onClick={onMinimize} disabled={!onMinimize} aria-label="Minimize">
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 6h6" /></svg>
      </button>
      <button type="button" className="light zoom" onClick={onZoom} disabled={!onZoom} aria-label={zoomed ? "Restore the size" : "Zoom"}>
        <svg viewBox="0 0 12 12" aria-hidden="true">{zoomed ? <path d="M3.5 6h5M6 8.5v-5" transform="rotate(45 6 6)" /> : <path d="M6 3v6M3 6h6" />}</svg>
      </button>
    </span>
  );
}
