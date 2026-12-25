import { expect, test, type Page } from "@playwright/test";

const signIn = async (page: Page) => {
  await page.goto("/admin/quote");
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(page.getByRole("searchbox", { name: "車款、零件或料號" })).toBeVisible();
};
const pickBike = async (page: Page, model: string) => {
  await page.getByRole("searchbox", { name: "車款、零件或料號" }).fill(model);
  await page.locator(".qx-bike .qx-list").getByRole("button", { name: model }).first().click();
  await expect(page.getByRole("searchbox", { name: "品名或料號" })).toBeVisible();
};
const tick = (page: Page, partNo: string) => page.getByRole("checkbox", { name: new RegExp(partNo) });
const total = (page: Page) => page.getByRole("status", { name: "合計" });
// At 1440 the quote is always open at the right.
const toQuote = async (page: Page) => {
  const next = page.getByRole("button", { name: "看估價" });
  if (await next.isVisible()) await next.click();
};
const step = async (page: Page, name: RegExp) => {
  const button = page.locator(".qx-steps").getByRole("button", { name });
  if (await button.isVisible()) await button.click();
};
const line = (page: Page, name: string) => page.getByRole("list", { name: "零件" }).getByRole("listitem").filter({ hasText: name });
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const small = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".qx button, .qx a, .qx input:not([type=checkbox]), .qx .qx-ticks label")]
  .filter((el) => el.checkVisibility())
  .map((el) => ({ text: (el.innerText || el.getAttribute("aria-label") || el.id).slice(0, 20), w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
  .filter(({ w, h }) => w < 44 || h < 44));

test("find the parts, type prices, copy the text", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const sent: string[] = [];
  page.on("request", (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ""}`));
  await signIn(page);
  await expect(page.getByText("這張估價只在這個頁面，沒有存檔。")).toBeVisible();
  await expect(total(page)).toContainText("還沒有項目");
  await page.screenshot({ path: `test-results/quote-1-bike-${info.project.name}.png` });

  await page.getByRole("searchbox", { name: "車款、零件或料號" }).fill("活力");
  await page.screenshot({ path: `test-results/quote-2-found-${info.project.name}.png` });
  await pickBike(page, "活力 125 FX12T5");
  await tick(page, "LR7D").check();
  await tick(page, "GTX7A-BS").check();
  await expect(total(page)).toContainText("不完整，2 項待確認");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(await small(page)).toEqual([]);
  await page.screenshot({ path: `test-results/quote-3-parts-${info.project.name}.png` });

  await toQuote(page);
  const plug = line(page, "LR7D"), battery = line(page, "GTX7A-BS");
  await expect(plug.getByLabel("單價（元）")).toHaveValue(""); // nothing is suggested
  await expect(plug.getByLabel("單價（元）")).toHaveAttribute("inputmode", "numeric");
  await plug.getByLabel("單價（元）").fill("250");
  await plug.getByRole("button", { name: "多一個" }).click();
  await expect(plug).toContainText("500 元");
  await expect(battery).toContainText("待確認");
  await page.getByRole("button", { name: "加一筆工資" }).click();
  const work = page.getByRole("list", { name: "工資" }).getByRole("listitem");
  await work.getByLabel("項目").fill("更換工資");
  await work.getByLabel("單價（元）").fill("300");
  await expect(total(page)).toContainText("800 元");
  await expect(total(page)).toContainText("不完整，1 項待確認");

  // Without a valid-until date it says what is missing and copies nothing.
  await page.getByRole("button", { name: "複製估價" }).click();
  await expect(page.getByText("請選有效日")).toBeVisible();
  await expect(page.getByRole("button", { name: "已複製" })).toHaveCount(0);
  await page.getByRole("button", { name: "7 天", exact: true }).click();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(await small(page)).toEqual([]);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `test-results/quote-4-lines-${info.project.name}.png` });
  await page.screenshot({ path: `test-results/quote-5-full-${info.project.name}.png`, fullPage: true });

  await page.getByRole("button", { name: "複製估價" }).click();
  await expect(page.getByRole("button", { name: "已複製" })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("車款：三陽 活力 125 FX12T5");
  expect(text).toMatch(/料號 LR7D\n　數量 2 × 250 = 500 元\n　來源：三陽/);
  expect(text).toMatch(/料號 GTX7A-BS\n　數量 1，單價待確認\n　來源：三陽/);
  expect(text).toContain("1. 更換工資：300 元");
  expect(text).toContain("合計 800 元（不完整，1 項待確認）");
  expect(text).toMatch(/有效日：到 \d{4}\/\d\d\/\d\d（.）\n追加項目先經同意。/);
  for (const link of text.match(/https:\S+/g)!) expect(new URL(link).hostname).toMatch(/(^|\.)sym-global\.com$|(^|\.)sym\.com\.tw$|(^|\.)sanyang\.com\.tw$/);

  // A later change takes 「已複製」 back.
  await battery.getByLabel("單價（元）").fill("1600");
  await expect(total(page)).toContainText("2,400 元");
  await expect(total(page)).toContainText("合計，共 3 項");
  await expect(page.getByRole("button", { name: "複製估價" })).toBeVisible();

  // Only sign-in is ever posted, and nothing of the quote is kept.
  for (const r of sent) {
    expect(r).not.toMatch(/1600|LR7D|更換工資|%E6%9B%B4/);
    if (/\/api\//.test(r) && r.startsWith("POST")) expect(r).toContain("/api/admin/session");
  }
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  expect(kept).not.toMatch(/1600|250|更換工資/);
  // The one thing kept is which part numbers are often used, on this device.
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /LR7D/.test(localStorage[k])))).toEqual(["hfd-parts-habits"]);
});

test("a wrong tap costs nothing", async ({ page }) => {
  await signIn(page);
  await pickBike(page, "活力 125 FX12T5");
  await tick(page, "LR7D").check();
  await toQuote(page);
  await line(page, "LR7D").getByLabel("單價（元）").fill("250");

  // Taken off by accident: put back with its price.
  await line(page, "LR7D").getByRole("button", { name: "拿掉" }).click();
  await expect(total(page)).toContainText("還沒有項目");
  await page.getByRole("button", { name: "放回來" }).click();
  await expect(line(page, "LR7D").getByLabel("單價（元）")).toHaveValue("250");
  // Unticked and ticked again in the list: the same.
  await step(page, /零件/);
  await tick(page, "LR7D").uncheck();
  await tick(page, "LR7D").check();
  await expect(total(page)).toContainText("250 元");

  // Another bike asks first.
  await page.getByRole("button", { name: "換車款" }).click();
  await page.getByRole("searchbox", { name: "車款、零件或料號" }).fill("GP125");
  await page.locator(".qx-bike .qx-list").getByRole("button").first().click();
  const ask = page.getByRole("dialog");
  await expect(ask).toContainText("會清掉");
  await ask.getByRole("button", { name: "不換" }).click();
  await expect(total(page)).toContainText("250 元");

  // So does every way out: a link, signing out, clearing.
  await page.getByRole("link", { name: "店主工作台" }).click();
  await ask.getByRole("button", { name: "留在估價" }).click();
  await page.getByRole("button", { name: "登出" }).click();
  await ask.getByRole("button", { name: "留在估價" }).click();
  await toQuote(page);
  await page.getByRole("button", { name: "清掉重來" }).click();
  await ask.getByRole("button", { name: "不要清" }).click();
  await expect(total(page)).toContainText("250 元");
  await page.getByRole("link", { name: "店主工作台" }).click();
  await ask.getByRole("button", { name: "離開並清掉" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("link", { name: "現場估價 →" }).click();
  await expect(total(page)).toContainText("還沒有項目");
});

test("the phone's back button goes one step back and never drops the quote", async ({ page }) => {
  await signIn(page);
  await pickBike(page, "活力 125 FX12T5");
  await tick(page, "LR7D").check();
  await toQuote(page);
  await page.goBack();
  await expect(page.locator(".qx")).not.toHaveAttribute("data-view", "quote");
  for (let i = 0; i < 4 && !(await page.getByRole("dialog").isVisible()); i++) {
    await page.goBack();
    await page.waitForTimeout(200);
  }
  await expect(page.getByRole("dialog")).toContainText("離開會清掉這張估價");
  await page.getByRole("dialog").getByRole("button", { name: "留在估價" }).click();
  await expect(page).toHaveURL(/\/admin\/quote$/);
  await expect(total(page)).toContainText("1 項待確認");
});

test("a list of 700 part numbers stays quick and the total stays in view", async ({ page }) => {
  await signIn(page);
  await pickBike(page, "NXC125N 1MS3");
  const boxes = page.getByRole("checkbox");
  // The first rows are drawn at once and the rest while scrolling, until all of them are there.
  const all = Number((await page.locator(".qx-parts .qx-count").innerText()).match(/\d+/)![0]);
  expect(all).toBeGreaterThan(600);
  // Instant: the site scrolls smoothly, and asking again every 50 ms would keep restarting that.
  await expect.poll(async () => {
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    return boxes.count();
  }, { intervals: [50] }).toBe(all);
  await boxes.last().check();
  await expect(total(page)).toContainText("1 項待確認");
  await expect(total(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("searchbox", { name: "品名或料號" })).toBeInViewport({ ratio: 1 }); // sticky
  // The bar never covers the last row.
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const [row, bar] = await Promise.all([page.locator(".qx-ticks li").last().boundingBox(), page.locator(".qx-bar").boundingBox()]);
  expect(row!.y + row!.height).toBeLessThanOrEqual(bar!.y + 1);

  await page.getByRole("searchbox", { name: "品名或料號" }).fill("來令片");
  expect(await boxes.count()).toBeLessThan(20);
  await expect(boxes.first()).toBeInViewport();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("the keyboard does not cover the total", async ({ page }) => {
  await signIn(page);
  await pickBike(page, "活力 125 FX12T5");
  await tick(page, "LR7D").check();
  await toQuote(page);
  await line(page, "LR7D").getByLabel("單價（元）").focus();
  // Playwright has no phone keyboard: shrink the visual viewport the way iOS reports one.
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, "height", { configurable: true, get: () => innerHeight - 336 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  const bar = (await page.locator(".qx-bar").boundingBox())!;
  const seen = await page.evaluate(() => innerHeight - 336);
  expect(Math.abs(bar.y + bar.height - seen)).toBeLessThanOrEqual(1);
});

test("the sign-in can run out without losing the quote", async ({ page, context }) => {
  await signIn(page);
  await page.getByRole("button", { name: "加一筆工資" }).or(page.locator(".qx-steps").getByRole("button", { name: /估價/ })).first().click();
  if (!(await page.getByRole("list", { name: "工資" }).isVisible())) await page.getByRole("button", { name: "加一筆工資" }).click();
  await page.getByRole("list", { name: "工資" }).getByLabel("單價（元）").fill("300");
  await context.clearCookies();
  await step(page, /車款/);
  await page.getByRole("searchbox", { name: "車款、零件或料號" }).fill("FX12T5");
  await page.locator(".qx-bike .qx-list").getByRole("button").first().click();
  const again = page.getByRole("region", { name: "重新登入" });
  await expect(again).toContainText("估價還在");
  await again.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(again).toHaveCount(0);
  await expect(tick(page, "LR7D")).toBeVisible();
  await expect(total(page)).toContainText("300 元");
});

test("a bike the factory data does not have is said plainly", async ({ page }) => {
  await signIn(page);
  await page.getByRole("searchbox", { name: "車款、零件或料號" }).fill("Vespa");
  await expect(page.getByText("請用車身號碼問原廠")).toBeVisible();
  await page.getByRole("button", { name: "只估工資" }).click();
  await expect(page.getByText("還沒選車款")).toBeVisible();
});

test("signed out, the API answers 401 and the page shows only the sign-in", async ({ page, request }) => {
  const res = await request.get("/api/admin/quote");
  expect(res.status()).toBe(401);
  expect(res.headers()["cache-control"]).toContain("no-store");
  await page.goto("/admin/quote");
  await expect(page.getByRole("button", { name: "以示範模式登入" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});
