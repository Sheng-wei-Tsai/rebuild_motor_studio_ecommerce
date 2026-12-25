import { existsSync, rmSync, writeFileSync } from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { bookingDays } from "../../src/lib/booking";
import { newBookingToken } from "../../src/lib/booking/token";

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const form = (patch: Record<string, unknown> = {}) => {
  const day = bookingDays(new Date())[3];
  return {
    token: newBookingToken(), serviceId: "maintenance", brandId: "sym", model: "Sample", note: "", name: "Test", phone: "0900000000",
    date: day.isoDate, time: "10:00", consent: true, ...patch,
  };
};

test.describe("phone only (default)", () => {
  test("service choice carries into a local-only phone booking summary", async ({ page }) => {
    await page.goto("/");
    // The service lies in its drawer on the tool chest.
    await page.locator("summary", { hasText: "保養、換機油" }).click();
    await page.getByRole("main").getByRole("link", { name: /保養、換機油/ }).click();
    await expect(page).toHaveURL(/\/booking\?service=maintenance$/);
    await expect(page.getByLabel("服務項目")).toHaveValue("maintenance");
    await expect(page.getByRole("button", { name: /開啟 LINE/ })).toHaveCount(0);
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" || request.url().includes("Sample125")) posts.push(request.url());
    });
    await page.getByLabel("品牌").selectOption({ label: "三陽" });
    await page.getByLabel("車型年份").fill("Sample125");
    await page.getByLabel("希望日期").selectOption({ index: 1 });
    await page.getByLabel("希望時段").selectOption("10:00");
    await page.getByRole("button", { name: "整理預約需求" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("Sample125");
    await expect(page.getByRole("main").getByRole("status")).toContainText("尚未送出預約");
    await expect(page.getByRole("main").getByRole("status").locator("a")).toHaveAttribute("href", /^tel:/);
    await expect(page.locator("input")).toHaveCount(1);
    expect(posts).toEqual([]);
  });

  test("offers no Sunday, no started time and no Saturday 17:00", async ({ page }) => {
    await page.goto("/services");
    await page.getByRole("main").locator('a[href^="/booking"]').first().click();
    const dates = page.getByLabel("希望日期").locator("option");
    await expect(dates).toHaveCount(8);
    const days = await dates.evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value));
    for (const day of days) {
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      expect(weekday).not.toBe(0);
      await page.getByLabel("希望日期").selectOption(day);
      const times = await page.getByLabel("希望時段").locator("option:not([disabled])").allTextContents();
      expect(times.length).toBeGreaterThan(0);
      expect(times.includes("17:00")).toBe(weekday !== 6);
      for (const time of times) expect(Date.parse(`${day}T${time}:00+08:00`)).toBeGreaterThan(Date.now() - 60_000);
    }
  });

  test("the API does not claim to have received anything", async ({ request }) => {
    const response = await request.post("/api/booking", { data: form() });
    expect(response.status()).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: "phone_only" });
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect((await request.post("/api/contact", { data: {} })).status()).toBe(404);
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });
    test("booking fields cannot be submitted into the URL", async ({ page }) => {
      await page.goto("/booking");
      await expect(page.locator("form")).toHaveCount(0);
      await page.getByLabel("服務項目").selectOption("maintenance");
      await page.getByLabel("品牌").selectOption({ label: "三陽" });
      await page.getByLabel("希望時段").selectOption("10:00");
      await page.getByLabel("車型年份").fill("Sample125");
      await page.getByLabel("車型年份").press("Enter");
      await page.getByRole("button", { name: "整理預約需求" }).click();
      await expect(page).toHaveURL(/\/booking$/);
      await expect(page.locator('main a[href^="tel:"]')).toBeVisible();
    });
  });
});

test.describe("online intake", () => {
  // next dev reloads env files while running. This one exists only during these
  // tests, keeps data in memory, and blanks every outside service.
  const envFile = ".env.development.local";
  let created = false;

  const waitForForm = (request: APIRequestContext, open: boolean) =>
    expect.poll(async () => (await (await request.get("/booking")).text()).includes("送出預約需求"), { timeout: 30_000 }).toBe(open);

  const write = (enabled: boolean) => {
    const blank = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "LINE_CHANNEL_ACCESS_TOKEN", "LINE_CHANNEL_SECRET", "LINE_OWNER_USER_IDS", "ADMIN_RP_ID", "ADMIN_ORIGIN"];
    writeFileSync(envFile, [`BOOKING_ONLINE_ENABLED=${enabled}`, "BOOKING_SLOT_CAPACITY=1", "BOOKING_RETENTION_DAYS=30", ...blank.map((k) => `${k}=`), ""].join("\n"));
  };

  test.beforeAll(async ({ playwright, baseURL }) => {
    if (existsSync(envFile)) throw new Error(`${envFile} already exists; move it away before running this test`);
    write(true);
    created = true;
    const request = await playwright.request.newContext({ baseURL });
    await waitForForm(request, true);
    await request.dispose();
  });
  test.afterAll(async ({ playwright, baseURL }) => {
    if (!created) return;
    // Deleting the file alone does not undo values that were already loaded.
    write(false);
    try {
      const request = await playwright.request.newContext({ baseURL });
      await waitForForm(request, false);
      await request.dispose();
    } finally {
      rmSync(envFile, { force: true });
    }
  });

  test("send, confirm, reschedule, reconfirm and cancel", async ({ page, browser, baseURL }, testInfo) => {
    test.setTimeout(90_000);
    const shot = (name: string, target = page) => target.screenshot({ path: `test-results/booking-${name}-${testInfo.project.name}.png`, fullPage: true });
    const requested: string[] = [];
    page.on("request", (r) => requested.push(`${r.url()} ${r.headers().referer ?? ""}`));

    await page.goto("/booking?service=maintenance");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("品牌").selectOption({ label: "三陽" });
    await page.getByLabel("車型年份").fill("Sample125");
    const day = await page.getByLabel("希望日期").locator("option").nth(2).getAttribute("value");
    await page.getByLabel("希望日期").selectOption(day);
    await page.getByLabel("希望時段").selectOption("10:00");
    await page.getByLabel("稱呼").fill("測試車主");
    await page.getByLabel("聯絡電話").fill("0900000000");
    const submit = page.getByRole("button", { name: "送出預約需求" });
    await submit.click(); // consent is still missing
    await expect(page.getByText("已收到，待門市確認")).toHaveCount(0);
    await page.getByText("個人資料蒐集告知", { exact: true }).click();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await shot("form");
    await page.getByRole("checkbox").check();

    // The first attempt gets no answer: nothing may look like a success.
    await page.route("**/api/booking", (route) => route.abort(), { times: 1 });
    await submit.click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("尚未送出預約");
    await submit.click();
    await expect(page.getByRole("heading", { name: "已收到，待門市確認" })).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText("預約成功");
    await shot("received");
    const link = await page.getByRole("link", { name: "查看、改期或取消" }).getAttribute("href");
    expect(link).toMatch(/^\/booking\/status#[\w-]{43}$/);
    const token = link!.split("#")[1];

    await page.getByRole("link", { name: "查看、改期或取消" }).click();
    const status = page.getByRole("main").getByRole("status");
    await expect(status).toContainText("已收到，待門市確認");
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
    await expect(page.getByRole("main")).not.toContainText(/測試車主|0900000000|Sample125/);

    // The shop, in its own browser.
    const { viewport, isMobile, hasTouch, deviceScaleFactor } = testInfo.project.use;
    const shop = await browser.newContext({ baseURL, viewport, isMobile, hasTouch, deviceScaleFactor });
    const desk = await shop.newPage();
    await desk.goto("/admin/bookings");
    await desk.getByRole("button", { name: "以示範模式登入" }).click();
    const card = desk.getByRole("listitem").filter({ hasText: "測試車主" }).filter({ hasText: "待確認" });
    await expect(card).toContainText("0900000000");
    await expect(card).toContainText("LINE 未通知");
    expect(await overflow(desk)).toBeLessThanOrEqual(0);
    await shot("desk", desk);
    await card.getByRole("button", { name: "確認", exact: true }).click();
    await expect(desk.getByRole("region", { name: "已確認" })).toContainText("測試車主");

    const reload = page.getByRole("button", { name: "重新整理狀態" });
    await reload.click();
    await expect(status).toContainText("門市已確認");
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: "改期", exact: true }).click();
    await page.getByLabel("希望日期").selectOption(day);
    await expect(page.getByLabel("希望時段").locator("option", { hasText: "10:00" })).toHaveCount(0);
    await page.getByLabel("希望時段").selectOption("11:00");
    await shot("move");
    await page.getByRole("button", { name: "送出新時段" }).click();
    await expect(status).toContainText("已收到，待門市確認");
    await expect(status).toContainText("11:00");

    await desk.getByRole("button", { name: "重新整理" }).click();
    await expect(card).toContainText("客人改過時段");
    await card.getByRole("button", { name: "確認", exact: true }).click();
    await expect(desk.getByRole("region", { name: "已確認" })).toContainText("11:00");
    await reload.click();
    await expect(status).toContainText("門市已確認");

    await page.getByRole("button", { name: "取消預約" }).click();
    await page.getByRole("button", { name: "確定取消" }).click();
    await expect(status).toHaveText("已取消");
    await expect(page.getByRole("button", { name: "改期", exact: true })).toHaveCount(0);
    await desk.getByRole("button", { name: "重新整理" }).click();
    await expect(desk.getByRole("region", { name: "待處理" })).toContainText("已取消");
    await desk.getByRole("region", { name: "待處理" }).getByRole("button", { name: "我知道了" }).click();
    await expect(desk.getByRole("region", { name: "已結案" })).toContainText("測試車主");
    await shop.close();

    expect(requested.filter((r) => r.includes(token))).toEqual([]);
  });

  test("a wrong link reveals nothing", async ({ page }) => {
    await page.goto(`/booking/status#${newBookingToken()}`);
    await expect(page.getByRole("main").getByRole("status")).toContainText("這條連結無效或已過期");
    await page.goto("/booking/status");
    await expect(page.getByRole("main").getByRole("status")).toContainText("這條連結無效或已過期");
  });
});
