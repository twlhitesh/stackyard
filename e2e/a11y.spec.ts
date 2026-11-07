import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function serious(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.html.slice(0, 120)}`)).toEqual([]);
}

test("main screens have no serious accessibility problems (30.1)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Stackyard" })).toBeVisible();
  await serious(page, "stacks window");

  await page.getByRole("button", { name: /Haunted House/ }).click();
  await expect(page.getByRole("button", { name: "Enter" })).toBeVisible();
  await serious(page, "card");

  await page.getByRole("button", { name: "Tools" }).click();
  await serious(page, "open menu");
  await page.getByRole("menuitemcheckbox", { name: "Author" }).click();
  await expect(page.getByRole("toolbar", { name: "Author tools" })).toBeVisible();
  await serious(page, "author mode");

  await page.getByRole("button", { name: "Enter" }).dblclick();
  await expect(page.getByRole("dialog", { name: /Button info/ })).toBeVisible();
  await serious(page, "part info");
  await page.getByRole("button", { name: "Script..." }).click();
  await expect(page.getByRole("textbox", { name: /Script of/ })).toBeVisible();
  await serious(page, "script editor");
});

test("everything works with the keyboard alone (30.2)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Welcome/ }).focus();
  await page.keyboard.press("Enter");
  const next = page.getByRole("button", { name: "Next", exact: true });
  await expect(next).toBeVisible();
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Say hello" })).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "Say hello" }).focus();
  await page.keyboard.press("Space");
  const dialog = page.getByRole("dialog", { name: "Message" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Hello! I am a button.")).toBeVisible();
  await page.keyboard.press("Enter"); // activates the default button
  await expect(dialog).toBeHidden();
  // focus came back to where it was
  await expect(page.getByRole("button", { name: "Say hello" })).toBeFocused();
});
