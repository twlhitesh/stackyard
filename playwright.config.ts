import { defineConfig, devices } from "@playwright/test";

// A port of its own, so the test server always starts fresh with the fake AI turned on
// and never reuses a normal dev server that talks to the real AI.
const PORT = 5174;
const BASE = `http://localhost:${PORT}`;

// WebKit is not installed on this machine, so the phone projects use Chromium with the phone's screen,
// touch and user agent. Set STACKYARD_MOBILE_ENGINE=webkit (after `npx playwright install webkit`) to use real WebKit for the iPhone.
const iphoneEngine = process.env.STACKYARD_MOBILE_ENGINE === "webkit" ? "webkit" : "chromium";
const { defaultBrowserType: _a, ...iphone } = devices["iPhone 13"];
const { defaultBrowserType: _b, ...pixel } = devices["Pixel 7"];

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  use: { baseURL: BASE, viewport: { width: 1280, height: 800 }, acceptDownloads: true },
  projects: [
    { name: "desktop", testIgnore: /mobile\.spec\.ts/ },
    { name: "iphone", testMatch: /mobile\.spec\.ts/, use: { ...iphone, browserName: iphoneEngine, baseURL: BASE } },
    { name: "pixel", testMatch: /mobile\.spec\.ts/, use: { ...pixel, browserName: "chromium", baseURL: BASE } },
  ],
  webServer: {
    command: `npm run dev -- --strictPort --port ${PORT}`,
    url: BASE,
    reuseExistingServer: false,
    timeout: 120_000,
    // The fake AI is switched on here and nowhere else. The server code refuses it in production and on Vercel.
    env: { STACKYARD_FAKE_AI: "1" },
  },
});
