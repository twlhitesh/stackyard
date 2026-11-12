// The website: what Stackyard is and why it exists. The computer (the app itself) lives at /stackyard.
// This page has no menus of its own and no workspace: every way in leads to the computer.
//
// Built to stay smooth: Site holds no state, so it renders once. Everything that changes (the AI status, the person whose
// eyes you are on) lives in a small component of its own.

import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { aiLine, useStatus } from "./aiStatus";
import { CtaLine } from "./fx/CtaLine";
import { EyeStrip, type EyeCell } from "./fx/EyeStrip";
import { Portal } from "./fx/Portal";
import { portalSupported } from "./fx/portalRings";
import { useHomeMotion } from "./fx/useHomeMotion";
import { navigate, preloadApp } from "./route";
import { soundOnFromSettings, useUiSounds } from "./useUiSounds";
import { Pip } from "./Sprite";

const WaveField = lazy(() => import("./fx/WaveField").then((m) => ({ default: m.WaveField })));

const IDEAS = ["A times-table game with a score", "A choose-your-own adventure about a lost robot", "A price list for a bake sale", "Flashcards for Spanish colors"];

// Who it is for. Each pair of eyes is a person and one small thing they might make; pressing it starts the AI on that idea.
const PEOPLE = [
  { key: "teachers", who: "Teachers", color: "#f2832e", line: "A spelling quiz for Friday, with a score at the end.", idea: "A spelling quiz for Friday with a score at the end" },
  { key: "parents", who: "Parents", color: "#8fc9a2", line: "A chore chart the kids tick off, with a star for a full week.", idea: "A chore chart the kids can tick off, with a star for a full week" },
  { key: "shops", who: "Shop owners", color: "#4a3d6e", line: "A price list you can change in a minute, with no website to run.", idea: "A price list for my shop that I can change in a minute" },
  { key: "hobbyists", who: "Hobbyists", color: "#f6c453", line: "A recipe box, a plant diary, a small game that is yours.", idea: "A recipe box where I can search my recipes" },
  { key: "students", who: "Students", color: "#ee7d8c", line: "Flashcards for tomorrow's test, turned over with one click.", idea: "Flashcards for tomorrow's science test" },
  { key: "anyone", who: "Anyone", color: "#fbf6ec", line: "The small thing you need that nobody sells.", idea: "A choose-your-own adventure story about a lost robot" },
];

const enter = (query = "") => navigate(`/stackyard${query}`);

function HeroAi() {
  const status = useStatus();
  return (
    <p className="hero-ai" data-state={status?.state ?? (status === null ? "unreachable" : "checking")} role="status">
      {aiLine(status)} {status && status.state !== "available" ? "The examples work without it." : "It all runs in your browser, and there is no account."}
    </p>
  );
}

/** Six pairs of eyes, one per kind of person. The one the pointer is on says what that person might make. */
const Ways = memo(function Ways() {
  const [active, setActive] = useState("teachers");
  const cells = useMemo<EyeCell[]>(() => PEOPLE.map((p) => ({ key: p.key, label: p.who, color: p.color, onClick: () => enter(`?ai=${encodeURIComponent(p.idea)}`) })), []);
  const now = PEOPLE.find((p) => p.key === active) ?? PEOPLE[0]!;
  return (
    <section className="ways" id="ways" aria-label="Who it is for" data-label="Who it is for">
      <EyeStrip cells={cells} active={active} onActive={setActive} label="Who it is for" />
      <aside className="ways-preview" aria-live="polite">
        <div className="ways-body">
          <p className="ways-eyebrow">Made for</p>
          <h3>{now.who}</h3>
          <p className="ways-big">{now.line}</p>
          <button className="push default" onClick={() => enter(`?ai=${encodeURIComponent(now.idea)}`)}>Start with this</button>
        </div>
      </aside>
    </section>
  );
});

function AskBand() {
  const status = useStatus();
  const st = status?.stats ?? {};
  // a percentage from a handful of runs says nothing, so it stays hidden until there are enough of them
  const firstTry = st.completed && st.completed >= 20 ? Math.round(((st.firstTry ?? 0) / st.completed) * 100) : null;
  return (
    <section data-reveal className="band ask" id="ask" aria-labelledby="ask-title" data-label="Ask the AI">
      <div className="ask-copy">
        <h2 id="ask-title">Try asking for one</h2>
        <p>The AI can only use commands from Stackyard's language reference. Before you see the result, Stackyard reads every script, presses the buttons on a hidden copy and runs the AI's own small tests, then tells you exactly what it checked. If something breaks, the AI gets the error in plain English and tries again, up to three times.</p>
        {firstTry !== null && <p className="ask-stat"><strong>{firstTry}%</strong> of finished stacks in the last 7 days needed no fixing.</p>}
        <p className="fine">You need to be 18 or older to use the AI. Don't type anything private.</p>
      </div>
      <div className="ask-ideas">
        {IDEAS.map((idea) => (
          <button key={idea} className="idea" onClick={() => enter(`?ai=${encodeURIComponent(idea)}`)}>
            <span>{idea}</span>
          </button>
        ))}
        <button className="idea own" onClick={() => enter("?ai=1")}>Describe your own</button>
      </div>
    </section>
  );
}

export default function Site() {
  const mainRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const { scrollTo } = useHomeMotion(mainRef, innerRef);
  useUiSounds(soundOnFromSettings);

  // while the first screen is on show, fetch the computer so entering it does not wait
  useEffect(() => {
    const id = setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(() => preloadApp(), { timeout: 1500 }) : preloadApp()), 1200);
    return () => clearTimeout(id);
  }, []);

  return (
    <>
      <nav className="sitebar" aria-label="Site">
        <div className="sitebar-links">
          <button className="sitelink" onClick={() => scrollTo("ways")}>Who it is for</button>
          <button className="sitelink" onClick={() => scrollTo("ask")}>Ask the AI</button>
          <button className="sitelink" onClick={() => navigate("/about")}>How it works</button>
        </div>
        <button className="site-cta" onClick={() => enter()} onPointerEnter={preloadApp} onFocus={preloadApp}>
          <span className="cta-long">Enter Stackyard</span>
          <span className="cta-short" aria-hidden="true">Enter</span>
        </button>
      </nav>
      <main className="home site" aria-label="Stackyard" ref={mainRef}>
        <div className="home-inner" ref={innerRef}>
          <section className="hero" aria-labelledby="hero-title" data-label="">
            <div className="hero-copy">
              <p className="hero-kicker">Inspired by HyperCard (1987). Made for Kiroween 2026.</p>
              <h1 id="hero-title">Describe an app.<br />Get one you can read.</h1>
              <p className="hero-sub">Stackyard is HyperCard rebuilt for the browser, with an AI that writes the stacks. You say what you want and it builds the app as black-and-white cards. Each button has a few lines of HyperTalk behind it, and they read like English. Change a word and the app changes with it.</p>
              <div className="hero-ctas">
                <CtaLine className="cta-primary" onClick={() => enter()} onPointerEnter={preloadApp}>Enter Stackyard</CtaLine>
              </div>
              <HeroAi />
            </div>
            {portalSupported() ? (
              <div className="wave-field hero-waves portal-panel">
                <Portal scroller={mainRef} />
              </div>
            ) : (
              <Suspense fallback={<div className="wave-field hero-waves" />}>
                <WaveField className="hero-waves" />
              </Suspense>
            )}
          </section>

          <Ways />

          <AskBand />

          <footer className="foot">
            <Pip mood="sleep" scale={3} />
            <p>In memory of Bill Atkinson (1951–2025). He made HyperCard, and it showed that people who don't program will build their own software if the language is one they can read.</p>
            <p className="fine">Stackyard is inspired by HyperCard. Apple has no connection to it. MIT licensed.</p>
            <div className="foot-links">
              <button className="link" onClick={() => navigate("/about")}>How Stackyard works</button>
              <button className="link" onClick={() => enter("?reference=1")}>Language reference</button>
              <button className="link" onClick={() => enter("?open=built")}>How this was built</button>
            </div>
          </footer>
        </div>
      </main>
    </>
  );
}