import { SAMPLES } from "../samples";
import type { Workspace } from "./store";
import { unavailableText, useStatus } from "./AiWindows";
import { Hero } from "./Hero";
import { Icon, ICONS } from "./Sprite";

/** What the AI helper's state is, in one plain sentence, for the first screen. */
export function aiLine(s: ReturnType<typeof useStatus>): string {
  if (s === undefined) return "Checking the AI helper...";
  if (s?.state === "available") return "The AI helper is ready.";
  return unavailableText(s);
}

const SAMPLE_ICON: Record<string, keyof typeof ICONS> = { welcome: "wave", haunted: "house", planets: "planet", recipes: "pot", built: "wrench" };

/** The screen a new visitor sees when no stack is open: what this is, how to start, what the AI needs. */
export function FirstScreen({ ws }: { ws: Workspace }) {
  const status = useStatus();
  const tour = SAMPLES.find((s) => s.key === "welcome")!;
  const open = (p: Partial<typeof ws.panels>) => {
    Object.assign(ws.panels, p);
    ws.emit();
  };
  return (
    <div className="desktop first">
      <section className="win welcome" aria-labelledby="first-title">
        <Hero />
        <div className="welcome-body">
          <h1 id="first-title">Stackyard</h1>
          <p className="lede">Stacks of cards that you can read, change and keep. Each card holds buttons and text, and each button has a short script written in HyperTalk, which reads like English.</p>
          <h2>How to start</h2>
          <ol>
            <li>Open a sample. It runs right here, with no account and no AI.</li>
            <li>Hold Ctrl and Alt and click any button to read its script. Change a word, press Save, and click the button again. (On a phone: Tools &gt; Author, then double-tap a button.)</li>
            <li>Or describe an app in plain words and let the AI build it: AI &gt; Make a stack with AI.</li>
          </ol>
          <h2>Samples</h2>
          <ul className="tiles" aria-label="Samples">
            {SAMPLES.map((s) => (
              <li key={s.key}>
                <button className="tile" onClick={() => void ws.openStack(s.build(), null)}>
                  <Icon name={SAMPLE_ICON[s.key] ?? "wave"} scale={3} />
                  <span className="tile-name">{s.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <h2>About the AI helper</h2>
          <p className="hint">It is for adults only: you confirm you are 18 or older the first time you use it. Please don't type private information.{status?.mode === "free" ? " The free AI service may use what you type to improve its products." : ""} Everything else in Stackyard works without the AI.</p>
          <p className="hint ai-line" role="status" data-state={status?.state ?? (status === null ? "unreachable" : "checking")}>{aiLine(status)}</p>
          <div className="win-actions">
            <button className="push" onClick={() => open({ library: true })}>All stacks...</button>
            <button className="push" onClick={() => open({ ai: "create" })}>Make a stack with AI...</button>
            <button className="push default" onClick={() => void ws.openStack(tour.build(), null)}>Start the short tour</button>
          </div>
        </div>
      </section>
    </div>
  );
}
