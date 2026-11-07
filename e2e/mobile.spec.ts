import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

// Runs once for an iPhone 13 and once for a Pixel 7 (see playwright.config.ts). Everything is done by tapping.

/** Nothing may make the page wider than the screen, and the card must be fully on screen. */
async function fitsScreen(page: Page, label: string) {
  const m = await page.evaluate(() => {
    const frame = document.querySelector(".card-frame")?.getBoundingClientRect();
    return { doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, width: window.innerWidth, height: window.innerHeight, frame: frame ? { left: frame.left, right: frame.right, top: frame.top, bottom: frame.bottom } : null };
  });
  expect(m.doc, `${label}: page scrolls sideways`).toBeLessThanOrEqual(m.width);
  expect(m.body, `${label}: body scrolls sideways`).toBeLessThanOrEqual(m.width);
  expect(m.frame, `${label}: no card on screen`).not.toBeNull();
  expect(m.frame!.left, `${label}: card cut off on the left`).toBeGreaterThanOrEqual(0);
  expect(m.frame!.right, `${label}: card cut off on the right`).toBeLessThanOrEqual(m.width);
  expect(m.frame!.bottom, `${label}: card cut off at the bottom`).toBeLessThanOrEqual(m.height);
}

/** Every visible control inside `selector` must be on screen horizontally and big enough to hit with a finger. */
async function targets(page: Page, selector: string, min: { w: number; h: number }, label: string) {
  const boxes = await page.evaluate(
    ([sel]) =>
      [...document.querySelectorAll<HTMLElement>(sel!)]
        .filter((el) => el.offsetParent !== null || getComputedStyle(el).position === "fixed")
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { name: el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 30) || el.className, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, left: r.left, right: r.right };
        })
        .filter((b) => b.w > 0 && b.h > 0),
    [selector],
  );
  expect(boxes.length, `${label}: found nothing to measure`).toBeGreaterThan(0);
  const tooSmall = boxes.filter((b) => b.w < min.w || b.h < min.h).map((b) => `${b.name} is ${b.w}x${b.h}`);
  expect(tooSmall, `${label}: too small to tap (need ${min.w}x${min.h})`).toEqual([]);
}

// WCAG 2.2 (2.5.8) asks for at least 24 by 24 CSS pixels. Controls on the card are drawn at 512x342 and shrunk to fit the phone,
// so they are measured after shrinking: tall enough to hit, and wide enough that a name stays readable.
const CHROME = { w: 24, h: 24 };
const ON_CARD = { w: 24, h: 18 };

async function openSample(page: Page, name: RegExp) {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Stackyard" })).toBeVisible();
  await page.getByRole("button", { name: "All stacks..." }).tap();
  await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
  await fitsScreenWindow(page);
  await page.getByRole("dialog", { name: "Stacks" }).getByRole("button", { name }).first().tap();
}

async function fitsScreenWindow(page: Page) {
  const box = await page.getByRole("dialog", { name: "Stacks" }).boundingBox();
  const width = await page.evaluate(() => window.innerWidth);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}

test("browse a sample by tapping: buttons, messages and cards work and nothing is cut off", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await openSample(page, /Welcome/);
  const title = page.getByRole("group", { name: "Title" });
  await expect(title).toContainText("Welcome to Stackyard");
  await fitsScreen(page, "first card");
  await targets(page, ".menubar .menu > button", CHROME, "menu bar");
  await targets(page, ".card-frame button.part", ON_CARD, "buttons on the card");

  // a button moves to another card
  await page.getByRole("button", { name: "Next", exact: true }).tap();
  await expect(title).toContainText("Try a button");
  await fitsScreen(page, "second card");

  // a button shows a message, and the message can be closed with a tap
  await page.getByRole("button", { name: "Say hello" }).tap();
  const message = page.getByRole("dialog", { name: "Message" });
  await expect(message.getByText("Hello! I am a button.")).toBeVisible();
  await targets(page, ".dialog button", CHROME, "message buttons");
  const box = await message.boundingBox();
  const width = await page.evaluate(() => window.innerWidth);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  await message.getByRole("button", { name: "OK" }).tap();
  await expect(message).toBeHidden();

  // the Go menu moves between cards
  await page.getByRole("button", { name: "Go", exact: true }).tap();
  await targets(page, ".menu-list button", CHROME, "Go menu");
  await page.getByRole("menuitem", { name: "Next card" }).tap();
  await expect(title).toContainText("Read the script");
  await page.getByRole("button", { name: "Back", exact: true }).tap();
  await expect(title).toContainText("Try a button");
  await fitsScreen(page, "after going back");

  // a window opens inside the screen and closes with a finger
  await page.getByRole("button", { name: "AI", exact: true }).tap();
  await page.getByRole("menuitem", { name: "Make a stack with AI..." }).tap();
  const ai = page.getByRole("dialog", { name: "Make a stack with AI" });
  await expect(ai).toBeVisible();
  const aiBox = await ai.boundingBox();
  expect(aiBox!.x).toBeGreaterThanOrEqual(0);
  expect(aiBox!.x + aiBox!.width).toBeLessThanOrEqual(width);
  await targets(page, ".win-close", CHROME, "window close button");
  await page.getByRole("button", { name: "Close Make a stack with AI" }).tap();
  await expect(ai).toBeHidden();
  await fitsScreen(page, "after closing a window");
  expect(errors).toEqual([]);
});

test("an exported stack opens offline on a phone and works by tapping", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await openSample(page, /Haunted House/);
  await expect(page.getByRole("button", { name: "Enter" })).toBeVisible();
  await page.getByRole("button", { name: "File", exact: true }).tap();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Export as one file" }).tap()]);
  const path = test.info().outputPath("haunted-phone.html");
  await download.saveAs(path);
  expect(fs.statSync(path).size).toBeGreaterThan(10_000);

  await context.setOffline(true);
  const file = await context.newPage();
  const requests: string[] = [];
  file.on("request", (r) => !r.url().startsWith("file:") && !r.url().startsWith("data:") && requests.push(r.url()));
  const problems: string[] = [];
  file.on("pageerror", (e) => problems.push(e.message));
  file.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await file.goto("file:///" + path.replace(/\\/g, "/"));

  await expect(file.getByRole("button", { name: "Enter" })).toBeVisible();
  await fitsScreen(file, "player first card");
  await targets(file, ".player-bar button", CHROME, "player bar");
  await targets(file, ".card-frame button.part", ON_CARD, "buttons in the player");
  const bar = await file.evaluate(() => [...document.querySelectorAll<HTMLElement>(".player-bar > *")].map((el) => el.getBoundingClientRect().right));
  expect(Math.max(...bar), "player bar runs off the screen").toBeLessThanOrEqual(await file.evaluate(() => window.innerWidth));

  await file.getByRole("button", { name: "Enter" }).tap();
  await expect(file.getByRole("button", { name: "Kitchen" })).toBeVisible({ timeout: 5000 });
  await fitsScreen(file, "player second card");
  await file.getByRole("button", { name: "Kitchen" }).tap();
  await expect(file.getByRole("button", { name: "Lantern" })).toBeVisible({ timeout: 5000 });
  await fitsScreen(file, "player third card");

  // the player's own buttons work with a tap
  await file.getByRole("button", { name: "Show scripts" }).tap();
  await expect(file.getByRole("button", { name: /Show scripts/ })).toHaveAttribute("aria-pressed", "true");
  expect(requests).toEqual([]);
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
});
