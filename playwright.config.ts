import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  use: { baseURL: "http://localhost:5173", viewport: { width: 1280, height: 800 }, acceptDownloads: true },
  webServer: { command: "npm run dev -- --strictPort", url: "http://localhost:5173", reuseExistingServer: true, timeout: 120_000 },
});
