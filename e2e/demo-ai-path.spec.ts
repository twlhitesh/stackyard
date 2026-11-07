import { expect, test, type Page } from "@playwright/test";

// The 3-minute demo story, start to end: the AI writes a stack, the author opens a button's script with
// Ctrl+Alt+click, changes one word, and the stack still runs. Uses the fake AI that playwright.config.ts switches on.

async function choose(page: Page, menu: string, item: string) {
  await page.getByRole("button", { name: menu, exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("AI makes a stack, a person changes one word in a script, and the stack still runs", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 1. describe an app; the AI (fake) builds it
  await page.goto("/");
  await page.getByRole("button", { name: "Close Stacks" }).click();
  await choose(page, "AI", "Make a stack with AI...");
  const make = page.getByRole("dialog", { name: "Make a stack with AI" });
  await make.getByRole("textbox").fill("A flashcard quiz about the planets with a score");
  await make.getByRole("checkbox", { name: /I am 18 or older/ }).check();
  await make.getByRole("button", { name: "Make it" }).click();
  await expect(page.getByRole("button", { name: "Begin", exact: true })).toBeVisible({ timeout: 10_000 });

  // 2. the stack runs
  await page.getByRole("button", { name: "Begin", exact: true }).click();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByRole("dialog", { name: "Message" })).toContainText("It is 4.");
  await page.getByRole("button", { name: "OK", exact: true }).click();

  // 3. Ctrl+Alt+click opens the script; the script is plain words
  await page.getByRole("button", { name: "Show answer" }).click({ modifiers: ["Control", "Alt"] });
  const editor = page.getByRole("textbox", { name: /Script of button "Show answer"/ });
  const before = await editor.inputValue();
  expect(before).toContain('answer "It is 4."');

  // 4. change one word, save
  await editor.fill(before.replace("4", "four"));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toBeHidden();

  // 5. the changed stack still runs, and the rest of it still works
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByRole("dialog", { name: "Message" })).toContainText("It is four.");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: "Begin", exact: true })).toBeVisible();

  // 6. the change is one step that can be taken back
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Undo/ }).click(); // undo shows the card where the change was made
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByRole("dialog", { name: "Message" })).toContainText("It is 4.");
  expect(errors).toEqual([]);
});
