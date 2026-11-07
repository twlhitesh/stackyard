// Dev helper: take screenshots of the running app. Usage: node scripts/shot.mjs <name> [steps...]
import { chromium } from "@playwright/test";
import fs from "node:fs";

const url = process.env.URL ?? "http://localhost:5173/";
fs.mkdirSync("shots", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()));
await page.goto(url);
await page.waitForTimeout(500);
await page.screenshot({ path: "shots/1-start.png" });
await page.getByRole("button", { name: /Haunted House/ }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: "shots/2-haunted.png" });
await page.getByRole("button", { name: "Enter" }).click();
await page.waitForTimeout(900);
await page.screenshot({ path: "shots/3-hall.png" });
console.log(errors.length ? errors.join("\n") : "no browser errors");
await browser.close();
