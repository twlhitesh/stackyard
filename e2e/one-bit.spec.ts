import { expect, test, type Page } from "@playwright/test";
import { PALETTE } from "../src/app/palette";

// Cards are 1-bit: the colors the browser computes for everything inside a card, and every pixel of every
// canvas, must be black or white. The app frame around the cards may use the Stackyard palette, and nothing else.
// (Letters are drawn by the browser's text engine, which may smooth their edges; that is not checked.)

const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(", ");
const PALETTE_RGB = Object.values(PALETTE).map(hexToRgb);

/** Colors used by `selector` elements that are not in `allowed` (rgb triples). With `strict`, transparency and opacity are not allowed either. */
async function stray(page: Page, selector: string, allowed: string[], strict: boolean): Promise<string[]> {
  return page.evaluate(
    ({ selector, allowed, strict }) => {
      const bad: string[] = [];
      const ok = (value: string) => {
        if (value === "rgba(0, 0, 0, 0)" || value === "transparent") return true;
        const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(value);
        if (!m) return false;
        if (strict && m[4] !== undefined && m[4] !== "1") return false;
        return allowed.includes(`${m[1]}, ${m[2]}, ${m[3]}`);
      };
      const name = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(" ")[0]}`;
      for (const el of document.querySelectorAll(selector)) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        const cs = getComputedStyle(el);
        const check = (what: string, value: string) => ok(value) || bad.push(`${name(el)} ${what} ${value}`);
        check("color", cs.color);
        check("background", cs.backgroundColor);
        for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
          if (parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== "none") check(`border-${side}`, cs[`border${side}Color`]);
        }
        if (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) check("outline", cs.outlineColor);
        if (strict && cs.opacity !== "1") bad.push(`${name(el)} opacity ${cs.opacity}`);
        if (cs.boxShadow !== "none") for (const c of cs.boxShadow.match(/rgba?\([^)]*\)/g) ?? []) check("shadow", c);
        if ((el as HTMLInputElement).placeholder) check("placeholder", getComputedStyle(el, "::placeholder").color);
      }
      return [...new Set(bad)];
    },
    { selector, allowed, strict },
  );
}

const BW = ["0, 0, 0", "255, 255, 255"];
const inCards = (page: Page) => stray(page, ".card-frame *", BW, true);
const inApp = (page: Page) => stray(page, "body, body *", [...BW, ...PALETTE_RGB], false);

async function strayPixels(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    document.querySelectorAll("canvas").forEach((c, i) => {
      if (!c.width || !c.height) return;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let gray = 0;
      for (let p = 0; p < d.length; p += 4) {
        const a = d[p + 3]!;
        if (a === 0) continue;
        const v = d[p]!;
        if (a !== 255 || d[p + 1] !== v || d[p + 2] !== v || (v !== 0 && v !== 255)) gray++;
      }
      if (gray) bad.push(`canvas ${i} (${c.width}x${c.height}) has ${gray} pixels that are not black or white`);
    });
    return bad;
  });
}

test("every sample card is pure black and white, and the app frame uses only the palette", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Stackyard" })).toBeVisible();
  expect(await inApp(page)).toEqual([]);
  await page.keyboard.press("Control+o");
  await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
  expect(await inApp(page)).toEqual([]);
  for (const name of [/Welcome/, /Haunted House/, /Planet Flashcards/, /Recipe Box/, /How Stackyard Was Built/]) {
    await page.getByRole("dialog", { name: "Stacks" }).getByRole("button", { name }).click();
    await expect(page.locator(".card-frame")).toBeVisible();
    expect(await inCards(page), String(name)).toEqual([]);
    expect(await inApp(page), String(name)).toEqual([]);
    expect(await strayPixels(page), String(name)).toEqual([]);
    await page.keyboard.press("Control+o");
    await expect(page.getByRole("dialog", { name: "Stacks" })).toBeVisible();
  }
});

test("author mode, a hidden part and the picture importer keep cards and pictures black and white", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Haunted House", exact: true }).click();
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Author" }).click();
  // a hidden part shows as a dotted outline, never as see-through gray
  await page.getByRole("button", { name: "Enter" }).dblclick();
  await expect(page.getByRole("dialog", { name: /Button info/ })).toBeVisible();
  await page.getByRole("checkbox", { name: "Visible" }).uncheck();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.locator(".part.ghost")).toHaveCount(1);
  expect(await inCards(page)).toEqual([]);
  expect(await inApp(page)).toEqual([]);
  await page.getByRole("button", { name: "Picture" }).click();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 120;
    c.height = 80;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 120, 80);
    grad.addColorStop(0, "#303030");
    grad.addColorStop(1, "#e0e0e0");
    g.fillStyle = grad;
    g.fillRect(0, 0, 120, 80);
    return c.toDataURL("image/png").split(",")[1]!;
  });
  await page.getByLabel("Choose a picture").setInputFiles({ name: "t.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByRole("img", { name: /Preview of the black and white picture/ })).toBeVisible();
  expect(await inApp(page)).toEqual([]);
  expect(await strayPixels(page)).toEqual([]); // the dithered preview is pure black and white
});

test("the AI window uses only the palette", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "AI", exact: true }).click();
  await page.getByRole("menuitem", { name: "Make a stack with AI..." }).click();
  const make = page.getByRole("dialog", { name: "Make a stack with AI" });
  await expect(make.getByRole("button", { name: "Make it" })).toBeDisabled();
  expect(await inApp(page)).toEqual([]);
  await make.getByRole("checkbox", { name: /I am 18 or older/ }).check();
  expect(await inApp(page)).toEqual([]);
});
