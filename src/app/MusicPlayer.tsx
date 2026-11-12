// The music player: a small strip in the corner while a disc has music. It names the track and its artist and
// licence (credit is required, and it links to the track's page), and has play and pause, another track, the mood,
// the volume and close. Keyboard: every control is a button or a slider with a label.

import { useEffect, useRef, useState } from "react";
import { MOODS } from "../ai/mood";
import { MOOD_LIST, music, useMusic } from "./music";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** `docked`: drawn inside the desk's bottom row; `notch`: inside the notch's open deck in a stack. Otherwise it floats. */
export function MusicPlayer({ docked = false, notch = false }: { docked?: boolean; notch?: boolean }) {
  const m = useMusic();
  const [moods, setMoods] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // the mood list closes when you click anywhere else or press Escape, so it never sits over something by mistake
  useEffect(() => {
    if (!moods) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setMoods(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), setMoods(false));
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc, true);
    return () => (window.removeEventListener("pointerdown", away, true), window.removeEventListener("keydown", esc, true));
  }, [moods]);
  if (!m.disc || (!m.track && !m.note)) return null;
  const t = m.track;
  const pct = t ? Math.min(100, (m.at / Math.max(1, t.seconds)) * 100) : 0;
  return (
    <aside className={`mp${m.playing ? " on" : ""}${docked ? " docked" : ""}${notch ? " notch" : ""}`} aria-label="Music">
      <span className="mp-disc" aria-hidden="true" />
      <div className="mp-text">
        {t ? (
          <>
            <a className="mp-title" href={t.page || t.url} target="_blank" rel="noopener noreferrer" title="The track's page (opens a new tab)">{t.title}</a>
            <span className="mp-credit">
              {t.creatorUrl ? <a href={t.creatorUrl} target="_blank" rel="noopener noreferrer">{t.creator}</a> : t.creator}
              {" · "}
              <a href={t.licenseUrl} target="_blank" rel="noopener noreferrer license">{t.license}</a>
              {" · "}
              {t.site}
            </span>
          </>
        ) : (
          <span className="mp-credit">{m.note}</span>
        )}
        {t && <span className="mp-line" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>}
      </div>
      <div className="mp-controls">
        <button className="mp-btn" data-sound="none" onClick={() => music.toggle()} aria-label={m.playing ? "Pause the music" : "Play the music"} title={m.playing ? "Pause" : "Play"}>
          {m.playing ? (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1" fill="currentColor" /><rect x="9.5" y="2" width="3.5" height="12" rx="1" fill="currentColor" /></svg>
          ) : (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor" /></svg>
          )}
        </button>
        <button className="mp-btn" data-sound="none" onClick={() => void music.next()} aria-label="Another track for this mood" title="Another track">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2.5 2.5v11l8-5.5z" fill="currentColor" /><rect x="11" y="2.5" width="2.5" height="11" rx="1" fill="currentColor" /></svg>
        </button>
        {/* in the notch nothing may pop out of its edges, so the mood and the volume are plain controls in the row */}
        {notch ? (
          <>
            <select className="mp-mood" aria-label="Mood of the music" value={m.mood ?? ""} onChange={(e) => void music.setMood(e.target.value as (typeof MOOD_LIST)[number]["key"])}>
              {MOOD_LIST.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
            <input className="mp-vol-inline" type="range" min={0} max={1} step={0.05} value={m.volume} onChange={(e) => music.setVolume(Number(e.target.value))} aria-label="Music volume" title="Volume" />
          </>
        ) : (
        <div className="mp-mood-wrap" ref={wrap}>
          <button className="mp-mood" onClick={() => setMoods((x) => !x)} aria-expanded={moods} aria-haspopup="menu" title="Change the mood">
            {(m.mood && MOODS[m.mood]?.label) || "Mood"}
          </button>
          {moods && (
            <div className="mp-moods" role="menu" aria-label="Mood and volume">
              {MOOD_LIST.map((x) => (
                <button key={x.key} role="menuitemradio" aria-checked={x.key === m.mood} onClick={() => (setMoods(false), void music.setMood(x.key))}>{x.label}</button>
              ))}
              {/* the volume lives here, so the strip stays short enough for its place */}
              <label className="mp-vol" title="Volume">
                <span>Volume</span>
                <input type="range" min={0} max={1} step={0.05} value={m.volume} onChange={(e) => music.setVolume(Number(e.target.value))} aria-label="Music volume" />
              </label>
            </div>
          )}
        </div>
        )}
        {t && !docked && !notch && <span className="mp-time" aria-hidden="true">{mmss(m.at)}</span>}
        <button className="mp-btn mp-close" onClick={() => music.close()} aria-label="Close the music (it stays off for this disc)" title="Close">
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </div>
    </aside>
  );
}
