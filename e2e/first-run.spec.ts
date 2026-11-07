import { expect, test } from "@playwright/test";

// What a new visitor sees. Each sentence on the first screen is a promise; these tests check the ones that can be checked.

test("the first screen says what Stackyard is, how to start, what the AI needs, and opens a sample without the AI", async ({ page }) => {
  await page.goto("/");
  const first = page.getByRole("region", { name: "Stackyard" });
  await expect(first.getByRole("heading", { level: 1, name: "Stackyard" })).toBeVisible();
  await expect(first).toContainText("Stacks of cards that you can read, change and keep");
  await expect(first.getByRole("heading", { name: "How to start" })).toBeVisible();
  await expect(first).toContainText("no account and no AI");
  await expect(first).toContainText("you confirm you are 18 or older");
  await expect(first).toContainText("don't type private information");
  await expect(first.getByRole("status")).toContainText("The AI helper is ready.");

  // the AI cannot be used before the 18+ box is ticked
  await first.getByRole("button", { name: "Make a stack with AI..." }).click();
  const make = page.getByRole("dialog", { name: "Make a stack with AI" });
  await make.getByRole("textbox").fill("A flashcard quiz about the planets");
  await expect(make.getByRole("button", { name: "Make it" })).toBeDisabled();
  await make.getByRole("checkbox", { name: /I am 18 or older/ }).check();
  await expect(make.getByRole("button", { name: "Make it" })).toBeEnabled();
  await make.getByRole("button", { name: "Close", exact: true }).click();

  // a sample opens from here with the AI cut off completely
  await page.getByRole("button", { name: "Close Stacks" }).click();
  await first.getByRole("button", { name: "Start the short tour" }).click();
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
  await expect(page.locator(".menubar .status")).toContainText("Welcome");
});

test("when the AI cannot be reached the first screen says so and samples still open", async ({ page }) => {
  await page.route("**/api/status", (r) => r.abort());
  await page.route("**/api/generate", (r) => r.abort());
  await page.goto("/");
  const first = page.getByRole("region", { name: "Stackyard" });
  await expect(first.getByRole("status")).toContainText("I couldn't reach the AI helper. Everything else in Stackyard works.");
  await page.getByRole("button", { name: "Close Stacks" }).click();
  await first.getByRole("button", { name: "Start the short tour" }).click();
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible();
});

test("the first screen fits a phone-sized window", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toContainText("Pick a sample to start");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toContainText("adults only");
  await page.getByRole("button", { name: "Close Stacks" }).click();
  const first = page.getByRole("region", { name: "Stackyard" });
  await expect(first).toBeVisible();
  const m = await page.evaluate(() => {
    const r = document.querySelector(".welcome")!.getBoundingClientRect();
    return { left: r.left, right: r.right, doc: document.documentElement.scrollWidth, width: window.innerWidth };
  });
  expect(m.left).toBeGreaterThanOrEqual(0);
  expect(m.right).toBeLessThanOrEqual(m.width);
  expect(m.doc).toBeLessThanOrEqual(m.width);
});
