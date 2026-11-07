import { expect, test, devices, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Takes a picture of every screen into docs/screenshots/. It only runs when asked, so the normal suite never rewrites the pictures:
//   $env:STACKYARD_SCREENSHOTS = "1"; npx playwright test screenshots --project=desktop
// It uses the fake AI that playwright.config.ts switches on, so no key or network is needed.
const DIR = path.resolve("docs", "screenshots");
const on = process.env.STACKYARD_SCREENSHOTS === "1";
test.skip(!on, "set STACKYARD_SCREENSHOTS=1 to take the screenshots");

async function shot(page: Page, name: string) {
  fs.mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(DIR, `${name}.png`) });
}
async function choose(page: Page, menu: string, item: string) {
  await page.getByRole("button", { name: menu, exact: true }).click();
  await page.locator(".menu-list button", { hasText: new RegExp("^\\W*" + item.replace(/[.]/g, "\\.")) }).first().click();
}
async function openSample(page: Page, name: RegExp) {
  await page.getByRole("button", { name }).first().click(); // the sample comes first, saved copies after it
  await expect(page.locator(".card-frame")).toBeVisible();
}
async function reopenLibrary(page: Page) {
  await choose(page, "File", "Stacks...");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
}

test("library, samples and card screens", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
  await shot(page, "01-first-screen");
  const samples: [RegExp, string][] = [[/Welcome/, "welcome"], [/Haunted House/, "haunted-house"], [/Planet Flashcards/, "planet-flashcards"], [/Recipe Box/, "recipe-box"], [/How Stackyard Was Built/, "how-stackyard-was-built"]];
  let n = 2;
  for (const [re, key] of samples) {
    if (n > 2) await reopenLibrary(page);
    await openSample(page, re);
    await shot(page, `${String(n++).padStart(2, "0")}-sample-${key}`);
    await choose(page, "Go", "Next card");
    await shot(page, `${String(n++).padStart(2, "0")}-sample-${key}-card-2`);
  }
  await choose(page, "Help", "About Stackyard");
  await shot(page, "12-about-dialog");
  await page.keyboard.press("Escape");
  await choose(page, "Help", "HyperTalk reference...");
  await shot(page, "13-reference-window");
  await page.keyboard.press("Escape");
});

test("author mode, editors and info windows", async ({ page }) => {
  await page.goto("/");
  await openSample(page, /Haunted House/);
  await choose(page, "Tools", "Author");
  await expect(page.getByRole("toolbar", { name: "Author tools" })).toBeVisible();
  await page.getByRole("button", { name: "Enter" }).click();
  await shot(page, "20-author-mode");
  await page.getByRole("button", { name: "Enter" }).dblclick();
  await expect(page.getByRole("dialog", { name: /Button info/ })).toBeVisible();
  await shot(page, "21-button-info");
  await page.getByRole("button", { name: "Script..." }).click();
  await expect(page.getByRole("textbox", { name: /Script of/ })).toBeVisible();
  await shot(page, "22-script-editor");
  await page.getByRole("textbox", { name: /Script of/ }).fill("on mouseUp\n  go to card \"Nowhere\nend mouseUp");
  await page.waitForTimeout(1200);
  await shot(page, "23-script-editor-mistake");
  await page.getByRole("button", { name: "Explain" }).click();
  await shot(page, "24-explain-window");
  await page.goto("/"); // the stack that was open comes back by itself, so open the stacks window again
  await reopenLibrary(page);
  await openSample(page, /Haunted House/);
  await choose(page, "Go", "Card overview...");
  await shot(page, "25-card-overview");
  await page.keyboard.press("Escape");
  await choose(page, "File", "Stack info...");
  await shot(page, "26-stack-info");
  await page.keyboard.press("Escape");
  await choose(page, "Tools", "Message");
  await page.getByRole("textbox", { name: /Type a HyperTalk line/ }).fill("put 2 + 2");
  await page.keyboard.press("Enter");
  await shot(page, "27-message-box");
  await choose(page, "File", "Share a play link...");
  // this big stack cannot fit in a link, and the window says so in plain words
  await expect(page.getByRole("alert").filter({ hasText: "too big for a play link" })).toBeVisible();
  await shot(page, "29-play-link-too-big");
});

test("AI windows", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
  await page.getByRole("button", { name: "Close Stacks" }).click();
  await choose(page, "AI", "Make a stack with AI...");
  await shot(page, "30-ai-make-empty");
  const make = page.getByRole("dialog", { name: "Make a stack with AI" });
  await make.getByRole("textbox").fill("A flashcard quiz about the planets with a score");
  await make.getByRole("checkbox", { name: /I am 18 or older/ }).check();
  await shot(page, "31-ai-make-filled");
  await make.getByRole("button", { name: "Make it" }).click();
  await expect(page.getByRole("button", { name: "Begin", exact: true })).toBeVisible({ timeout: 10_000 });
  await shot(page, "32-ai-made-stack");
  await choose(page, "File", "Share a play link...");
  await expect(page.getByRole("textbox", { name: "Play link" })).toBeVisible();
  await shot(page, "28-play-link");
  await page.keyboard.press("Escape");
  await choose(page, "AI", "Change this stack with AI...");
  const change = page.getByRole("dialog", { name: "Change this stack with AI" });
  await shot(page, "33-ai-change-empty");
  await change.getByRole("textbox").fill("Add a thank you card at the end");
  await change.getByRole("button", { name: "Change it" }).click();
  const diff = page.getByRole("dialog", { name: "What the AI changed" });
  await expect(diff).toBeVisible({ timeout: 10_000 });
  await diff.getByRole("button", { name: /Changed: button "Begin"/ }).click();
  await shot(page, "34-ai-what-changed");
  await diff.getByRole("button", { name: "Keep it" }).click();
  await choose(page, "AI", "I have an access code...");
  await shot(page, "35-ai-access-code");
  await page.keyboard.press("Escape");
  await choose(page, "AI", "How the AI is doing...");
  await shot(page, "36-ai-stats");
  await page.keyboard.press("Escape");
});

test("error dialog", async ({ page }) => {
  await page.goto("/");
  await openSample(page, /Haunted House/);
  await page.getByRole("button", { name: "Enter" }).click({ modifiers: ["Control", "Alt"] });
  await page.getByRole("textbox", { name: /Script of/ }).fill('on mouseUp\n  -- hide a button that is not on this card\n  hide button "Ghost"\nend mouseUp');
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.getByRole("dialog", { name: "Script error" })).toBeVisible();
  await shot(page, "37-error-dialog");
});

test("picture import", async ({ page }) => {
  await page.goto("/");
  await openSample(page, /Welcome/);
  await choose(page, "Tools", "Author");
  await page.getByRole("button", { name: "Picture" }).click();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 240;
    c.height = 160;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 240, 160);
    grad.addColorStop(0, "#202020");
    grad.addColorStop(1, "#f0f0f0");
    g.fillStyle = grad;
    g.fillRect(0, 0, 240, 160);
    g.fillStyle = "#808080";
    g.beginPath();
    g.arc(120, 80, 50, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL("image/png").split(",")[1]!;
  });
  await shot(page, "40-picture-import-empty");
  await page.getByLabel("Choose a picture").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByRole("img", { name: /Preview of the black and white picture/ })).toBeVisible();
  await shot(page, "41-picture-import-preview");
});

test("phone size", async ({ browser }) => {
  const { defaultBrowserType: _ignored, ...iphone } = devices["iPhone 13"];
  const ctx = await browser.newContext({ ...iphone });
  const page = await ctx.newPage();
  await page.goto("http://localhost:5174/");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
  await shot(page, "50-phone-first-screen");
  await page.getByRole("button", { name: /Haunted House/ }).tap();
  await expect(page.locator(".card-frame")).toBeVisible();
  await shot(page, "51-phone-card");
  await page.getByRole("button", { name: "Tools", exact: true }).tap();
  await shot(page, "52-phone-menu");
  await page.getByRole("menuitemcheckbox", { name: "Author" }).tap();
  await shot(page, "53-phone-author");
  await ctx.close();
});
