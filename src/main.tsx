import { createRoot } from "react-dom/client";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/vt323/latin-400.css";
import "./app/styles.css";
import { isPlayHash } from "./export/playLink";

const root = createRoot(document.getElementById("root")!);

// A play link (page address + #play=...) opens the player only. The editor and the AI code are not even loaded.
async function boot() {
  if (isPlayHash(location.hash)) {
    const { PlayLinkPage } = await import("./player/PlayLinkPage");
    root.render(<PlayLinkPage hash={location.hash} />);
  } else {
    const { App } = await import("./app/App");
    root.render(<App />);
  }
}
void boot();

// Pasting another play link into the same tab only changes the #, so start over.
window.addEventListener("hashchange", () => isPlayHash(location.hash) && location.reload());
