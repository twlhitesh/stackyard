// Dev helper: take screenshots of the running app (npm run dev must be running).
import { chromium } from "@playwright/test";
import fs from "node:fs";

const url = process.env.URL ?? "http://localhost:5173/";
fs.mkdirSync("shots", { recursive: true });
const browser = await chromium.launch();
const errors = [];
const watch = (page) => {
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()));
};

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
watch(page);
await page.goto(url);
await page.getByRole("button", { name: /Haunted House/ }).click();
await page.getByRole("button", { name: "Enter" }).click();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Tools" }).click();
await page.getByRole("menuitemcheckbox", { name: "Author" }).click();
await page.getByRole("button", { name: "Stairs" }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: "shots/4-author.png" });
await page.getByRole("button", { name: "Stairs" }).dblclick();
await page.getByRole("button", { name: "Script..." }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: "shots/5-script.png" });
await page.close();

const phone = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
watch(phone);
await phone.goto(url);
await phone.getByRole("button", { name: /Planet Flashcards/ }).tap();
await phone.waitForTimeout(500);
await phone.screenshot({ path: "shots/6-phone.png" });
console.log(errors.length ? errors.join("\n") : "no browser errors");
await browser.close();
