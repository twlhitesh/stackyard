import { expect, test, type Page } from "@playwright/test";

// These tests talk to the fake AI that playwright.config.ts switches on for its own dev server.
// No network, no key, same answers every time.

async function choose(page: Page, menu: string, item: string) {
  await page.getByRole("button", { name: menu, exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("make a stack with the AI, change it, read what changed, and undo it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
  await page.getByRole("button", { name: "Close Stacks" }).click();

  // the function behind /api is the test one: it is on and needs no key
  const status = await page.request.get("/api/status");
  expect((await status.json()).state).toBe("available");

  // ---- make a stack from a description ----
  await choose(page, "AI", "Make a stack with AI...");
  const make = page.getByRole("dialog", { name: "Make a stack with AI" });
  await make.getByRole("textbox").fill("A flashcard quiz about the planets with a score");
  await make.getByRole("checkbox", { name: /I am 18 or older/ }).check();
  const created = page.waitForResponse((r) => r.url().endsWith("/api/generate"));
  await make.getByRole("button", { name: "Make it" }).click();
  const createdBody = await (await created).json();
  expect(createdBody.ok).toBe(true);
  expect(createdBody.kind).toBe("stack");
  expect(createdBody.stack.name).toBe("Fake Quiz");

  await expect(page.getByRole("dialog", { name: "Make a stack with AI" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Begin", exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("group", { name: "Idea" })).toContainText("You asked for: A flashcard quiz about the planets with a score");
  await expect(page.locator(".menubar .status")).toContainText("Fake Quiz");

  // ---- change it ----
  await choose(page, "AI", "Change this stack with AI...");
  const change = page.getByRole("dialog", { name: "Change this stack with AI" });
  await change.getByRole("textbox").fill("Add a thank you card at the end");
  const changed = page.waitForResponse((r) => r.url().endsWith("/api/generate"));
  await change.getByRole("button", { name: "Change it" }).click();
  const changedBody = await (await changed).json();
  expect(changedBody.ok).toBe(true);
  expect(changedBody.kind).toBe("changes");
  expect(changedBody).not.toEqual(createdBody);

  // ---- the diff window ----
  const diff = page.getByRole("dialog", { name: "What the AI changed" });
  await expect(diff).toBeVisible({ timeout: 10_000 });
  const entries = diff.getByRole("list", { name: "Changes" });
  await expect(entries.getByRole("button")).toHaveText(['Changed: button "Begin" on card "Start"', 'Added: card "Thank you"', 'Added: field "Title" on card "Thank you"', 'Added: button "Home" on card "Thank you"']);
  await expect(page.getByRole("button", { name: "Begin", exact: true })).toHaveClass(/changed/);
  await entries.getByRole("button", { name: /Changed: button "Begin"/ }).click();
  const before = diff.locator(".diff pre").nth(0);
  const after = diff.locator(".diff pre").nth(1);
  await expect(after).toContainText('play "chime"');
  await expect(before).not.toContainText("chime");

  // the new script runs
  await page.getByRole("button", { name: "Begin", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show answer" })).toBeVisible({ timeout: 5000 });

  // ---- undo it all ----
  await diff.getByRole("button", { name: "Undo it all" }).click();
  await expect(diff).toBeHidden();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /^Undo/ })).toBeDisabled(); // the change was one single step
  await page.keyboard.press("Escape");

  // the stack is back as it was made: no "Thank you" card, and the old script
  await choose(page, "Go", "Last card");
  await expect(page.getByRole("button", { name: "Show answer" })).toBeVisible();
  await choose(page, "Go", "First card");
  await page.getByRole("button", { name: "Begin", exact: true }).click({ modifiers: ["Control", "Alt"] });
  const script = await page.getByRole("textbox", { name: /Script of button "Begin"/ }).inputValue();
  expect(script).toContain('go to card "Question"');
  expect(script).not.toContain("chime");
  expect(errors).toEqual([]);
});
