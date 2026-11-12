// If something on the page breaks while it is drawing, this shows a calm, plain-English page instead of a blank
// one, and says what is safe: stacks are saved in the browser as you go. It never shows the program's own error text
// (that is for the console), because people should not have to read words like those.

import { Component, type ErrorInfo, type ReactNode } from "react";

export class CrashScreen extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }
  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error("Stackyard stopped drawing the page:", error, info.componentStack);
    document.documentElement.classList.add("ready");
  }
  render(): ReactNode {
    if (!this.state.broken) return this.props.children;
    const onApp = location.pathname.startsWith("/stackyard");
    return (
      <main className="crash" role="alert">
        <svg className="crash-mark" viewBox="0 0 24 24" width="56" height="56" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="9" y="1" width="13" height="16" fill="#f6c453" stroke="#1e1914" strokeWidth="1.5" />
          <rect x="5" y="4" width="13" height="16" fill="#f2832e" stroke="#1e1914" strokeWidth="1.5" />
          <path d="M1 7H11L15 11V23H1Z" fill="#fbf6ec" stroke="#1e1914" strokeWidth="1.5" />
          <path d="M11 7V11H15" fill="none" stroke="#1e1914" strokeWidth="1.5" />
          <rect x="3" y="14" width="4" height="1.5" fill="#1e1914" />
          <rect x="8" y="14" width="4" height="1.5" fill="#1e1914" />
          <rect x="5" y="18.5" width="5" height="1.5" fill="#1e1914" />
        </svg>
        <h1>Something on this page stopped working.</h1>
        <p>Your stacks are safe: Stackyard saves them in this browser as you go. Reloading the page usually fixes it.</p>
        <div className="crash-actions">
          <button className="push default" onClick={() => location.reload()}>Reload the page</button>
          <button className="push" onClick={() => location.assign(onApp ? "/stackyard" : "/")}>{onApp ? "Back to the desk" : "Back to the start"}</button>
        </div>
        <p className="crash-fine">If it keeps happening, it is a bug in Stackyard, not something you did.</p>
      </main>
    );
  }
}
