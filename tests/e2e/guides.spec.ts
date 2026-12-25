import { expect, test, type Page } from "@playwright/test";

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name !== "mobile") await page.setViewportSize({ width: 1440, height: 1000 });
});

test("guide index lists guides, filters by category and stays inside the viewport", async ({ page }, testInfo) => {
  await page.goto("/guide");
  await expect(page.getByRole("heading", { level: 1, name: "天母騎士的保養指南" })).toBeVisible();
  const cards = page.locator(".guide-card");
  const total = await cards.count();
  expect(total).toBeGreaterThanOrEqual(6);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: `test-results/guide-${testInfo.project.name === "mobile" ? 390 : 1440}.png`, fullPage: true });

  await page.getByRole("navigation", { name: "依主題篩選" }).getByRole("link", { name: "車款保養" }).click();
  await expect(page).toHaveURL(/category=/);
  await expect(page.getByRole("link", { name: "車款保養", exact: true })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => cards.count()).toBeLessThan(total);
  await expect(cards.filter({ hasText: "勁戰" })).toBeVisible();

  await page.goto("/services");
  await expect(page.getByRole("main").getByRole("link", { name: "天母騎士的保養指南" })).toHaveAttribute("href", "/guide");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "保養指南" })).toHaveAttribute("href", "/guide");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});

test("勁戰 guide shows the official parts table, JSON-LD and a booking CTA", async ({ page }) => {
  await page.goto("/guide/cygnus-maintenance-tianmu");
  await expect(page).toHaveTitle(/勁戰.*好發達車業$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/guide\/cygnus-maintenance-tianmu$/);

  const table = page.locator("table.guide-parts");
  await expect(table).toBeVisible();
  await expect(table.getByText("B8R-E7641-00")).toBeVisible();
  await expect(page.getByText("規格以台灣官方手冊為準").first()).toBeVisible();
  const sources = table.getByRole("link", { name: /核對資料/ });
  expect(await sources.count()).toBeGreaterThan(5);
  for (const href of await table.locator("a").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).hostname)))
    expect(href).toBe("www.yamaha-motor.com.tw");
  await table.locator("summary").first().click();
  await expect(table.locator("details[open] a").first()).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);

  const types = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t)["@type"]);
  expect(types).toEqual(expect.arrayContaining(["FAQPage", "Service", "BreadcrumbList"]));

  // No confirmed LINE ID in tests: the phone replaces the add-friend button.
  await expect(page.locator(".guide-hero-actions").getByRole("link", { name: /致電/ })).toHaveAttribute("href", /^tel:/);
  await expect(page.locator('a[href*="line.me"]')).toHaveCount(0);

  await page.getByRole("link", { name: "預約這項服務" }).click();
  await expect(page).toHaveURL(/\/booking\?service=maintenance$/);
  await expect(page.getByLabel("服務項目")).toHaveValue("maintenance");
});

test("every guide renders without overflow; unknown guides are 404", async ({ page, request }) => {
  await page.goto("/guide");
  const hrefs = await page.locator(".guide-card").evaluateAll((els) => els.map((e) => e.getAttribute("href")!));
  for (const href of hrefs) {
    expect((await page.goto(href))?.status()).toBe(200);
    await expect(page.locator(".guide-faq").first()).toBeVisible();
    expect(await overflow(page), href).toBeLessThanOrEqual(1);
  }
  expect((await request.get("/guide/this-guide-does-not-exist")).status()).toBe(404);
});

test("llms.txt is served as plain text", async ({ request }) => {
  const res = await request.get("/llms.txt");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/plain");
  expect(await res.text()).toContain("/guide/tianmu-exhaust-inspection");
});

test("a journal post links to its related guide and back", async ({ page }) => {
  await page.goto("/journal");
  await page.locator(".journal-card").filter({ hasText: "偉士牌" }).first().click();
  const box = page.getByRole("complementary", { name: "相關天母保養指南" });
  await expect(box.getByRole("link").first()).toHaveAttribute("href", "/guide/vespa-classic-repair-taipei");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await box.getByRole("link").first().click();
  await expect(page.locator('.guide-links a[href^="/journal/"]').first()).toBeVisible();
});

test("owner console copies IG, Google and Threads text in one click", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/admin/journal");
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await page.locator(".jadmin-list button").filter({ hasText: "偉士牌" }).first().click();
  const editor = page.getByRole("region", { name: "草稿內容" });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

  for (const [button, field] of [
    ["複製 Google 商家動態", "Google 商家動態"],
    ["複製 Threads 師傅筆記", "Threads 師傅筆記"],
  ]) {
    const text = await editor.getByLabel(field).inputValue();
    expect(text).toContain("偉士牌");
    await editor.getByRole("button", { name: button }).click();
    await expect(editor.getByRole("button", { name: "已複製 ✓" })).toBeVisible();
    expect(await clipboard()).toBe(text);
  }
  await editor.getByRole("button", { name: "複製 IG 文案＋Hashtags" }).click();
  await expect.poll(clipboard).toContain("#天母機車行");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});
