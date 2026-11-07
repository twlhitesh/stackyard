import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("sample opens, a script can be read and changed, and the exported file works offline", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.getByRole("button", { name: /Haunted House/ }).click();
  await expect(page.getByRole("button", { name: "Enter" })).toBeVisible();

  // play: a button's script moves to another card
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.getByRole("button", { name: "Kitchen" })).toBeVisible({ timeout: 5000 });

  // read a script (Ctrl+Alt+click), change a word, save, and see the change run
  await page.getByRole("button", { name: "Kitchen" }).click({ modifiers: ["Control", "Alt"] });
  const editor = page.getByRole("textbox", { name: /Script of button "Kitchen"/ });
  await expect(editor).toBeVisible();
  const text = await editor.inputValue();
  expect(text).toContain('go to card "Kitchen"');
  await editor.fill(text.replace('go to card "Kitchen"', 'go to card "Library"'));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Kitchen" }).click();
  await expect(page.getByRole("button", { name: "Old book" })).toBeVisible({ timeout: 5000 });

  // export one file
  await page.getByRole("button", { name: "File" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Export as one file" }).click()]);
  const path = test.info().outputPath("haunted.html");
  await download.saveAs(path);
  const html = fs.readFileSync(path, "utf8");
  expect(html.length).toBeLessThan(1_000_000);
  expect(html).toContain("Content-Security-Policy");
  expect(html).toContain("connect-src 'none'");
  expect(html).not.toContain("/api/generate");

  // open it from disk with the network cut off
  await context.setOffline(true);
  const file = await context.newPage();
  const requests: string[] = [];
  file.on("request", (r) => !r.url().startsWith("file:") && !r.url().startsWith("data:") && requests.push(r.url()));
  const fileErrors: string[] = [];
  file.on("pageerror", (e) => fileErrors.push(e.message));
  file.on("console", (m) => m.type() === "error" && fileErrors.push(m.text()));
  await file.goto("file:///" + path.replace(/\\/g, "/"));
  await expect(file.getByRole("button", { name: "Enter" })).toBeVisible();
  await file.getByRole("button", { name: "Enter" }).click();
  await expect(file.getByRole("button", { name: "Library" })).toBeVisible({ timeout: 5000 });
  // the changed word survived the export
  await file.getByRole("button", { name: "Kitchen" }).click();
  await expect(file.getByRole("button", { name: "Old book" })).toBeVisible({ timeout: 5000 });
  expect(requests).toEqual([]);
  expect(fileErrors).toEqual([]);
  expect(errors).toEqual([]);
});
