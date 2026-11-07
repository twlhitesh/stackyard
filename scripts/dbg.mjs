import { chromium } from "@playwright/test";
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type()==="error" && errs.push(m.text()));
await p.goto("http://localhost:5173/"); await p.getByRole("button", { name: /Haunted House/ }).click(); await p.waitForTimeout(500);
await p.getByRole("button", { name: "Enter" }).click(); await p.waitForTimeout(2500);
console.log("frame fx:", await p.locator(".card-frame").getAttribute("data-fx"));
console.log("parts:", await p.locator(".card-frame .part").count(), "canvas:", await p.locator(".card-frame canvas").count());
console.log("content anim:", await p.locator(".card-content").evaluate(e => getComputedStyle(e).animationName + " " + getComputedStyle(e).clipPath + " " + getComputedStyle(e).opacity));
await p.screenshot({ path: "shots/3-hall.png" }); console.log(errs.join("|") || "no errors"); await b.close();
