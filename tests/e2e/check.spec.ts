import { expect, test, type Page } from "@playwright/test";

const LAUNCH = "起步抖動／加速無力";
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name !== "mobile") await page.setViewportSize({ width: 1440, height: 1000 });
});

test("rider checks 六代勁戰 and carries it into a booking that is not submitted", async ({ page }, testInfo) => {
  await page.goto("/check");
  await expect(page).toHaveTitle("車款原廠規格與症狀快篩 | 好發達車業");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  const types = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t)["@type"]);
  expect(types).toEqual(expect.arrayContaining(["WebApplication", "HowTo"]));

  const bike = page.getByRole("button", { name: "六代勁戰", exact: true });
  await expect(async () => {
    await bike.click();
    await expect(bike).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: "查規格與可能原因" }).click();
  await expect(page.locator(".check-form").getByRole("alert")).toHaveText("請至少選一個症狀。");

  await page.getByLabel("里程（km）").fill("12000");
  await page.getByRole("checkbox", { name: LAUNCH }).check();
  await page.getByLabel("補充說明（選填）").fill("ABC1234 上坡明顯");
  const response = page.waitForResponse("**/api/check");
  await page.getByRole("button", { name: "查規格與可能原因" }).click();
  expect(await (await response).text()).not.toContain("ABC1234");

  const result = page.getByRole("region", { name: "六代勁戰 的檢查方向" });
  await expect(result.getByText("建議盡快檢查")).toBeVisible();
  await expect(result.getByText("實際狀況與報價依現場拆檢為準")).toBeVisible();
  await expect(result.locator(".check-causes li")).toHaveCount(3);
  await expect(result.locator('.check-cta a[href^="tel:"]')).toBeVisible();
  await expect(result.locator('a[href="/line"], a[href*="line.me"]')).toHaveCount(0);
  await expect(result.getByText("10,000–19,999 km")).toBeVisible();
  const sources = result.getByRole("link", { name: /核對官方手冊/ });
  await expect(sources.first()).toBeVisible();
  for (const host of await result.locator(".check-specs a").evaluateAll((els) => els.map((a) => (a as HTMLAnchorElement).hostname)))
    expect(host).toBe("www.yamaha-motor.com.tw");
  await result.locator("summary").filter({ hasText: "傳動皮帶" }).click();
  await expect(result.getByText("B8R-E7641-00")).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: `test-results/check-${testInfo.project.name === "mobile" ? 390 : 1440}.png`, fullPage: true });

  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  await result.getByRole("link", { name: "帶入這台車與症狀預約進廠" }).click();
  await expect(page).toHaveURL(/\/booking\?service=repair&bike=/);
  expect(decodeURIComponent(page.url())).not.toMatch(/ABC1234|上坡/);
  await expect(page.getByLabel("服務項目")).toHaveValue("repair");
  await expect(page.getByLabel("品牌")).toHaveValue("山葉");
  await expect(page.getByLabel("車型年份")).toHaveValue("六代勁戰");
  await expect(page.getByLabel("症狀或備註（選填）")).toHaveValue(`症狀：${LAUNCH}；里程約 12,000 km`);
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.getByRole("radio", { name: "10:00" }).check();
  await page.getByRole("button", { name: "整理預約需求" }).click();
  await expect(page.getByRole("status")).toContainText(LAUNCH);
  await expect(page.getByRole("status")).toContainText("尚未送出預約");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(posts).toEqual([]);
});

test("偉士牌 gets an honest gap note and the specialist service", async ({ page }) => {
  await page.goto("/check");
  const bike = page.getByRole("button", { name: "偉士牌", exact: true });
  await expect(async () => {
    await bike.click();
    await expect(bike).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
  await page.getByRole("checkbox", { name: "冷車難發／發不動" }).check();
  await page.getByRole("button", { name: "查規格與可能原因" }).click();
  await expect(page.getByText("目前沒有可公開核對的偉士牌台灣官方料號")).toBeVisible();
  await expect(page.locator(".check-specs")).toHaveCount(0);
  await expect(page.locator('.check-guides a[href="/guide/vespa-classic-repair-taipei"]')).toBeVisible();
  await expect(page.getByRole("link", { name: "帶入這台車與症狀預約進廠" })).toHaveAttribute("href", /service=vespa-specialist/);
});

test("booking query values are cleaned before they are shown", async ({ page }) => {
  await page.goto(`/booking?service=nope&bike=${encodeURIComponent("迪爵 ABC1234")}&note=${encodeURIComponent("打 0912345678 <b>抖</b>" + "長".repeat(400))}`);
  await expect(page.getByLabel("服務項目")).toHaveValue("");
  await expect(page.getByLabel("車型年份")).toHaveValue("迪爵");
  const note = await page.getByLabel("症狀或備註（選填）").inputValue();
  expect(note).not.toContain("0912345678");
  expect(note.length).toBeLessThanOrEqual(160);
  await expect(page.getByRole("main").locator("b")).toHaveCount(0);
});

test("other pages link to the check without overflowing", async ({ page }) => {
  for (const path of ["/guide", "/services", "/journal"]) {
    await page.goto(path);
    await expect(page.getByRole("main").locator('a[href="/check"]')).toBeVisible();
    await expect(page.getByRole("contentinfo").locator('a[href="/check"]')).toBeVisible();
    expect(await overflow(page), path).toBeLessThanOrEqual(1);
  }
});
