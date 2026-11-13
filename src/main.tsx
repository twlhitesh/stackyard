import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { LazyMotion, MotionConfig } from "motion/react";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/vt323/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/permanent-marker/latin-400.css";
import "@fontsource/patrick-hand/latin-400.css";
import "./app/styles.css";
import "./app/effects.css";
import "./app/shell.css";
import "./app/home.css";
import "./app/stack.css";
import "./app/fusion.css";
import "./app/capsule.css";
import "./app/site.css";
import "./app/about.css";
import "./app/desk.css";
import "./app/disc.css";
import "./app/chrome.css";
import { isPlayHash } from "./export/playHash";
import { RouteCurtain } from "./app/RouteCurtain";
import { useRoute } from "./app/route";

import Site from "./app/Site";
import { markReady } from "./app/ready";
import { setCanonical, setThemeColor, setTitle } from "./app/tab";
import { CrashScreen } from "./app/Crash";
const App = lazy(() => import("./app/App").then((m) => ({ default: m.App })));
const About = lazy(() => import("./app/About"));

// the animation features arrive after the first paint; the home page draws without them
const loadMotion = () => import("./app/motionFeatures").then((m) => m.default);

function Root() {
  const route = useRoute();
  useEffect(() => {
    document.documentElement.dataset.route = route === "/stackyard" ? "app" : "home";
    setCanonical(route);
    // the computer sets its own title and toolbar colour as you move around it (App.tsx, tab.ts)
    if (route !== "/stackyard") {
      setTitle(route === "/about" ? "How Stackyard works · Stackyard" : "Stackyard: describe an app, get one you can read");
      setThemeColor("#fbf6ec");
    }
  }, [route]);
  return (
    <LazyMotion features={loadMotion} strict>
    <MotionConfig reducedMotion="user">
      {route === "/stackyard" ? <Suspense fallback={null}><App key="app" /></Suspense> : route === "/about" ? <Suspense fallback={null}><About key="about" /></Suspense> : <Site key="site" />}
      <RouteCurtain />
    </MotionConfig>
    </LazyMotion>
  );
}

const root = createRoot(document.getElementById("root")!);

// A play link (page address + #play=...) opens the player only. The editor and the AI code are not even loaded.
async function boot() {
  if (isPlayHash(location.hash)) {
    const { PlayLinkPage } = await import("./player/PlayLinkPage");
    root.render(
      <LazyMotion features={loadMotion}>
        <PlayLinkPage hash={location.hash} />
      </LazyMotion>,
    );
  } else {
    // wait (briefly) for the three fonts the first screen uses, so text does not reflow after it appears
    const fonts = Promise.all([
      document.fonts.load('400 16px "Atkinson Hyperlegible"'),
      document.fonts.load('700 16px "Atkinson Hyperlegible"'),
      document.fonts.load('400 16px "Pixelify Sans"'),
    ]).catch(() => undefined);
    await Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]);
    root.render(
      <CrashScreen>
        <Root />
      </CrashScreen>,
    );
    requestAnimationFrame(() => requestAnimationFrame(markReady));
  }
}
void boot();

// Pasting another play link into the same tab only changes the #, so start over.
window.addEventListener("hashchange", () => isPlayHash(location.hash) && location.reload());
