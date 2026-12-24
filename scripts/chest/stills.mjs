// Photographs the live scene for the pictures shown before it loads and wherever it is not shown:
//   node scripts/chest/stills.mjs http://localhost:3000 /tmp/stills [closed,maintenance,...]
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const [url, out, only] = process.argv.slice(2);
const ids = JSON.parse(readFileSync("src/lib/chest-model.json", "utf8")).drawers.map((d) => d.id);
const names = only ? only.split(",") : ["closed", ...ids];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const HIDE = "header,.stage-wall,.chest-still,.chest-glow,.chest-hint,.walk-shot,.sheet,.chest summary,nextjs-portal,[aria-label='開啟常見問題']{visibility:hidden!important}.chest{mask:none!important;-webkit-mask:none!important}.walk-pin,.walk-cam{position:static!important;animation:none!important}.stage-wall{display:none!important}";
// layout: page size, crop from the left, pixels per unit
const shots = {
  "closed-wide": [1920, 928, 1920, 800, 1.25], "open-wide": [1456, 1028, 1170, 900, 1.25],
  "closed-tall": [899, 1300, 899, 920, 1.565], "open-tall": [899, 1300, 899, 920, 1.565],
};
await Promise.all(["wide", "tall"].map(async (layout) => {
  for (const name of names) {
    const [w, h, cw, ch, dpr] = shots[`${name === "closed" ? "closed" : "open"}-${layout}`];
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    await page.goto(url);
    await page.locator(".chest[data-mode=live]").waitFor({ timeout: 60000 });
    await page.addStyleTag({ content: HIDE });
    if (name !== "closed") await page.evaluate((id) => (document.querySelector(`[data-drawer=${id}]`).open = true), name);
    await page.waitForTimeout(name === "closed" ? 1200 : 3500);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    const box = await page.locator(".chest canvas").boundingBox();
    await page.screenshot({ path: `${out}/${name === "closed" ? "" : "open-"}${name}-${layout}.png`, clip: { x: 0, y: box.y, width: cw, height: ch } });
    if (Math.round(box.height) !== ch) console.log(`${name}-${layout}: the canvas is ${box.height} high, not ${ch}`);
    await page.close();
  }
}));
await browser.close();
