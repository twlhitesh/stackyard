import { createRoot } from "react-dom/client";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/vt323/latin-400.css";
import "./app/styles.css";
import { App } from "./app/App";

createRoot(document.getElementById("root")!).render(<App />);
