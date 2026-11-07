import { expect, test } from "@playwright/test";

// The status capsule hangs from the menu bar and shows what is happening (Requirement 35).

test("the capsule follows the stack, the card, a running script and Stop", async ({ page }) => {
  await page.goto("/");
  const capsule = page.locator(".capsule");
  await expect(capsule).toContainText("Stackyard");
  await page.getByRole("button", { name: "Haunted House", exact: true }).click();
  await expect(capsule).toContainText("Haunted House");
  await expect(capsule).toContainText(/1 \/ \d+/);

  // changing card shows where you are
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(capsule).toContainText("Hall");

  // a long Run makes the capsule grow and offer Stop
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("menuitem", { name: "Message" }).click();
  await page.getByRole("textbox", { name: /Type a HyperTalk line/ }).fill("wait 20 seconds");
  await page.keyboard.press("Enter");
  await expect(capsule).toHaveAttribute("data-size", "wide");
  await expect(capsule).toContainText("Running a script");
  await capsule.getByRole("button", { name: "Stop" }).click();
  await expect(capsule).toHaveAttribute("data-size", "compact", { timeout: 3000 });

  // clicking the idle capsule opens the card overview
  await capsule.getByRole("button", { name: /Show all cards/ }).click();
  await expect(page.getByRole("dialog", { name: "Cards" })).toBeVisible();
});

test("the capsule stays clear of the card and the menus", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Welcome", exact: true }).click();
  const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
  const capsule = await box(".capsule");
  const card = await box(".card-frame");
  const menus = await box(".menubar");
  expect(capsule.y).toBeGreaterThanOrEqual(menus.y + menus.height - 1);
  expect(capsule.y + capsule.height).toBeLessThanOrEqual(card.y - 6); // the card's bezel is 8 px wide
});
