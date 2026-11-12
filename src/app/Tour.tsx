// The tour coach: walks beside the tour stack, explains each chapter, and ticks tasks off as you do them.

import { useEffect, useMemo, useRef, useState } from "react";
import { SAMPLES } from "../samples";
import type { ObjectRef } from "../model/types";
import { Highlighted } from "./highlight";
import { Icon, Pip } from "./Sprite";
import type { Workspace } from "./store";
import { CHAPTERS, chapterDone, chapterOfCard, type TourCtx } from "./tourChapters";

const KEY = "stackyard:tour";

function loadDone(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function Confetti() {
  // a burst of square pixels in the palette; purely decorative
  const bits = useMemo(() => Array.from({ length: 18 }, (_, i) => ({ i, x: (i * 37) % 100, d: (i % 6) * 60, c: ["pumpkin", "lantern", "moss", "rose"][i % 4] })), []);
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b) => <span key={b.i} className={`bit ${b.c}`} style={{ left: `${b.x}%`, animationDelay: `${b.d}ms` }} />)}
    </div>
  );
}

export function TourCoach({ ws }: { ws: Workspace }) {
  const doneRef = useRef<Set<string>>(loadDone());
  const [done, setDone] = useState<Set<string>>(() => new Set(doneRef.current));
  const counts = useRef(new Map<string, number>());
  const index = chapterOfCard(ws.card?.name ?? "");
  const ch = CHAPTERS[index]!;
  const complete = chapterDone(ch, done);
  const [celebrate, setCelebrate] = useState<string | null>(null);

  const mark = (id: string) => {
    if (doneRef.current.has(id)) return;
    doneRef.current.add(id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...doneRef.current]));
    } catch {
      /* progress just isn't kept */
    }
    setDone(new Set(doneRef.current));
  };

  // tick tasks off from what really happens
  useEffect(() => {
    const ctx = (): TourCtx => ({
      ws,
      partName: (ref: ObjectRef) => (ref.type === "part" ? (ws.findPart(ref.id)?.name ?? "") : ""),
      count: (key, by = 0) => {
        const v = (counts.current.get(key) ?? 0) + by;
        counts.current.set(key, v);
        return v;
      },
      isDone: (id) => doneRef.current.has(id),
    });
    return ws.on((e) => {
      const c = CHAPTERS[chapterOfCard(ws.card?.name ?? "")]!;
      for (const t of c.tasks) if (t.onEvent && !doneRef.current.has(t.id) && t.onEvent(e, ctx())) mark(t.id);
    });
  }, [ws]);
  // tasks that are about the current state
  useEffect(() => {
    for (const t of ch.tasks) if (t.now && !done.has(t.id) && t.now(ws)) mark(t.id);
  });
  // celebrate once when a chapter is finished
  useEffect(() => {
    if (complete && ch.tasks.length > 0 && celebrate !== ch.id) {
      setCelebrate(ch.id);
      ws.flash("saved", `Chapter done: ${ch.title}`, 2200);
    }
  }, [complete, ch.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const goChapter = (i: number) => {
    const target = ws.stack!.cards.find((c) => c.name === CHAPTERS[i]!.cards[0]);
    if (target) ws.goToCard(target.id);
  };
  const finished = CHAPTERS.filter((c) => c.tasks.length && chapterDone(c, done)).length;
  const total = CHAPTERS.filter((c) => c.tasks.length).length;
  const script = ch.notes ? (ws.card?.parts.find((p) => p.script.includes(ch.notes![0]!.line))?.script ?? "") : "";

  return (
    <aside className="coach" aria-label="Tour guide">
      <div className="coach-top">
        <button className="rail-home" onClick={() => ws.goHome()}>
          <span aria-hidden="true">←</span> Leave the tour
        </button>
        <div className="coach-progress" role="progressbar" aria-label="Tour progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={finished}>
          <span style={{ width: `${(finished / total) * 100}%` }} />
        </div>
        <ol className="coach-dots" aria-label="Chapters">
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <button className={`dot ${i === index ? "on" : ""} ${c.tasks.length && chapterDone(c, done) ? "done" : ""}`} aria-label={`Chapter ${i + 1}: ${c.title}`} aria-current={i === index ? "step" : undefined} onClick={() => goChapter(i)} />
            </li>
          ))}
        </ol>
      </div>

      <div className={`coach-scene ${complete && ch.tasks.length ? "won" : ""}`} key={ch.id}>
        <Pip mood={complete && ch.tasks.length ? "happy" : ch.mood} scale={5} />
        <Icon name={ch.icon} scale={4} />
        {complete && ch.tasks.length > 0 && <Confetti />}
      </div>

      <div className="coach-body" key={`b-${ch.id}`}>
        <span className="eyebrow">Chapter {index + 1} of {CHAPTERS.length}</span>
        <h2 className="coach-title">{ch.title}</h2>
        {ch.text.map((t, i) => <p key={i}>{t}</p>)}

        {ch.tasks.length > 0 && (
          <ul className="tasks" aria-label="Your tasks">
            {ch.tasks.map((t) => (
              <li key={t.id} className={done.has(t.id) ? "done" : ""}>
                <span className="tick" aria-hidden="true" />
                <span className="task-text">
                  {t.text}
                  {t.optional && <em> (optional)</em>}
                  <span className="sr-only">{done.has(t.id) ? " Done." : " Not done yet."}</span>
                </span>
                {t.help && !done.has(t.id) && <button className="link" onClick={() => t.help!.run(ws)}>{t.help.label}</button>}
              </li>
            ))}
          </ul>
        )}

        {ch.notes && script && (
          <div className="annotated">
            <Highlighted text={script} label="The script, line by line" />
            <dl>
              {ch.notes.map((n) => (
                <div key={n.line}>
                  <dt><code>{n.line}</code></dt>
                  <dd>{n.says}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {ch.ai && (
          <ol className="pipeline" aria-label="How the AI builds a stack">
            {["You describe it", "The AI writes cards and HyperTalk", "Stackyard parses every script", "It presses every button on a hidden copy", "Problems go back to the AI", "You get a stack that runs"].map((s, i) => (
              <li key={s}><span className="pipe-n">{i + 1}</span>{s}</li>
            ))}
          </ol>
        )}

        {ch.finale && (
          <div className="finale">
            {SAMPLES.filter((s) => s.key !== "tour").map((s) => (
              <button key={s.key} className="finale-tile" onClick={() => void ws.openSample(s.build())}>
                <strong>{s.name}</strong>
                <span>{s.blurb}</span>
              </button>
            ))}
            <button className="push default wide" onClick={() => ws.openAi("create")}>Make my own with the AI</button>
          </div>
        )}
      </div>

      <div className="coach-foot">
        <button className="push" disabled={index === 0} onClick={() => goChapter(index - 1)}>Back</button>
        {index < CHAPTERS.length - 1 ? (
          <button className={`push ${complete ? "default" : ""}`} onClick={() => goChapter(index + 1)}>{complete ? "Next chapter" : "Skip"}</button>
        ) : (
          <button className="push default" onClick={() => ws.goHome()}>Finish</button>
        )}
      </div>
    </aside>
  );
}
