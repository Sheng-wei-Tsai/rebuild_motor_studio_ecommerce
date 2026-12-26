import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { BOOKING_CONSENT_VERSION, bookingDays } from "../../src/lib/booking";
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
  test("English intake keeps visit preferences local when online requests are closed", async ({ page }, info) => {
    const posts: string[] = [];
    page.on("request", (r) => { if (r.method() === "POST" || r.url().includes("Sample125")) posts.push(r.url()); });
    await page.goto("/en/booking?service=repair");
    await page.getByLabel("Scooter model").fill("Sample125");
    await page.getByLabel("Preferred time").selectOption({ label: "Afternoon" });
    await expect(page.locator(".mechanic-note")).toContainText("下午");
    await expect(page.getByLabel("Phone number")).toHaveCount(0);
    await expect(page.getByText("Request a time online")).toHaveCount(0);
    await expect(page.locator(".job-sheet a[href^='tel:']")).toHaveAttribute("href", "tel:+886228735552");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/en-phone-${info.project.name}.png`, fullPage: true });
    expect(posts).toEqual([]);
  });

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
    await page.getByRole("radio", { name: "10:00" }).check();
    await page.getByRole("button", { name: "整理預約需求" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("Sample125");
    await expect(page.getByRole("main").getByRole("status")).toContainText("尚未送出預約");
    await expect(page.getByRole("main").getByRole("status").locator("a")).toHaveAttribute("href", /^tel:/);
    await expect(page.locator("input:not([type=radio])")).toHaveCount(1);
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
      const times = await page.getByRole("radio").evaluateAll((all) => all.map((r) => (r as HTMLInputElement).value));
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
    // Smooth scrolling without scripts leaves the test tool waiting for a frame that never comes.
    test.use({ javaScriptEnabled: false, contextOptions: { reducedMotion: "reduce" } });
    test("booking fields cannot be submitted into the URL", async ({ page }) => {
      await page.goto("/booking");
      await expect(page.locator("form")).toHaveCount(0);
      await page.getByLabel("服務項目").selectOption("maintenance");
      await page.getByLabel("品牌").selectOption({ label: "三陽" });
      await page.getByRole("radio", { name: "10:00" }).check();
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
    writeFileSync(envFile, [`BOOKING_ONLINE_ENABLED=${enabled}`, `BOOKING_NOTICE_APPROVED=${BOOKING_CONSENT_VERSION}`, ...blank.map((k) => `${k}=`), ""].join("\n"));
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

  test("English intake requires consent, handles a full slot and recovers a lost receipt", async ({ page }, info) => {
    const tokens: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/booking")) tokens.push(r.postDataJSON().token);
    });
    await page.goto("/en/booking?service=repair");
    await page.getByLabel("Scooter model").fill("Sample125");
    await page.getByText("Request a time online").click();
    await page.getByLabel("Visit date").selectOption({ index: 5 });
    await page.getByLabel("Visit time").selectOption("10:00");
    await page.getByLabel("Scooter brand").selectOption("sym");
    await page.getByLabel("Your name").fill("Sample Rider");
    await page.getByLabel("Phone number").fill("0900000000");
    const send = page.getByRole("button", { name: "Send visit request" });
    await send.click();
    expect(tokens).toEqual([]);
    await page.getByText("How we use your data").click();
    await page.getByRole("checkbox").check();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/en-request-${info.project.name}.png`, fullPage: true });
    await page.route("**/api/booking", (route) => route.fulfill({ status: 409, json: { error: "slot_full" } }), { times: 1 });
    await send.click();
    await expect(page.getByRole("alert").filter({ hasText: "no longer available" })).toBeVisible();
    await expect(page.getByLabel("Visit time")).toBeDisabled();
    await page.getByLabel("Visit date").selectOption({ index: 6 });
    await page.getByLabel("Visit time").selectOption("16:00");
    await page.route("**/api/booking", async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort();
    }, { times: 1 });
    await send.click();
    await expect(page.getByText(/couldn’t verify receipt/)).toBeVisible();
    await send.click();
    await expect(page.getByRole("heading", { name: /Waiting for confirmation/ })).toBeVisible();
    expect(tokens).toHaveLength(3);
    expect(new Set(tokens).size).toBe(1);
    await expect(page.getByRole("link", { name: /Check, reschedule/ })).toHaveAttribute("href", /^\/booking\/status#[\w-]{43}$/);
    await expect(page.locator("main")).not.toContainText(/Sample Rider|0900000000|Sample125/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/en-received-${info.project.name}.png`, fullPage: true });
    await page.getByRole("link", { name: /Check, reschedule/ }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("已收到，待門市確認");
    await page.getByRole("button", { name: "取消預約" }).click();
    await page.getByRole("button", { name: "確定取消" }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText("已取消");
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
    await page.getByRole("radio", { name: "10:00" }).check();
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
    const [ticket] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "存下預約單" }).click()]);
    expect(ticket.suggestedFilename()).toMatch(/^HFD-[0-9A-F]{6}\.png$/);
    await ticket.saveAs(`test-results/booking-ticket-${testInfo.project.name}.png`);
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
    await expect(page.getByRole("radio", { name: "10:00 原時段" })).toBeDisabled();
    await page.getByRole("radio", { name: "11:00" }).check();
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
    const cancelled = desk.getByRole("region", { name: "待處理" }).getByRole("listitem").filter({ hasText: "測試車主" }).filter({ hasText: "已取消" });
    await cancelled.getByRole("button", { name: "我知道了" }).click();
    await expect(desk.getByRole("region", { name: "最近 30 天結案" })).toContainText("測試車主");
    await shop.close();

    expect(requested.filter((r) => r.includes(token))).toEqual([]);
  });

  test("a time with two bikes is shown as full before anything is filled in", async ({ page, request }, testInfo) => {
    const day = bookingDays(new Date())[testInfo.project.name === "desktop" ? 4 : 5];
    const send = (time: string) => request.post("/api/booking", { data: form({ date: day.isoDate, time }), headers: { "x-forwarded-for": newBookingToken() } });
    for (const time of ["11:00", "11:00", "13:30"]) expect((await send(time)).status()).toBe(201);
    expect((await send("11:00")).status()).toBe(409);

    await page.goto("/en/booking");
    await page.getByText("Request a time online").click();
    await page.getByLabel("Visit date").selectOption(day.isoDate);
    await expect(page.getByRole("option", { name: "11:00 · Full" })).toHaveJSProperty("disabled", true);
    await expect(page.getByRole("option", { name: "13:30 · 1 left" })).toHaveJSProperty("disabled", false);

    await page.goto("/booking");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".booking-form h2").first()).toHaveText("哪天方便");
    await page.getByLabel("希望日期").selectOption(day.isoDate);
    await expect(page.getByRole("radio", { name: "11:00 已滿" })).toBeDisabled();
    await expect(page.getByRole("radio", { name: "13:30 剩 1 位" })).toBeEnabled();
    await expect(page.getByRole("radio", { name: "10:00", exact: true })).toBeEnabled();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/booking-full-${testInfo.project.name}.png` });

    // Someone else takes the last place while this customer is typing.
    await page.getByRole("radio", { name: "13:30" }).check();
    expect((await send("13:30")).status()).toBe(201);
    await page.getByLabel("服務項目").selectOption("maintenance");
    await page.getByLabel("品牌").selectOption({ label: "三陽" });
    await page.getByLabel("車型年份").fill("Sample125");
    await page.getByLabel("稱呼").fill("測試");
    await page.getByLabel("聯絡電話").fill("0900000000");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "送出預約需求" }).click();
    await expect(page.locator(".booking-form [role=alert]")).toContainText("剛被約滿");
    await expect(page.getByRole("radio", { name: "13:30 已滿" })).toBeDisabled();
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(page.getByLabel("車型年份")).toHaveValue("Sample125");
  });

  test("the shop finds a customer, hands over a copy and erases them on request", async ({ page, request }, testInfo) => {
    const name = `測試${testInfo.project.name}`;
    const phone = testInfo.project.name === "desktop" ? "0900-000-771" : "0900-000-882";
    const day = bookingDays(new Date())[testInfo.project.name === "desktop" ? 6 : 7];
    const send = (patch: object) => request.post("/api/booking", { data: form({ date: day.isoDate, name, phone, ...patch }), headers: { "x-forwarded-for": newBookingToken() } });
    expect((await send({ model: "Sample 125" })).status()).toBe(201);
    expect((await send({ model: "Sample 125", time: "11:00", phone: `+886 ${phone.slice(1)}`, note: "起步會抖" })).status()).toBe(201);

    const urls: string[] = [];
    page.on("request", (r) => urls.push(r.url()));
    await page.goto("/admin/bookings");
    await page.getByRole("button", { name: "以示範模式登入" }).click();
    const panel = page.getByRole("region", { name: "找客人" });
    await panel.getByRole("searchbox").fill(`${phone.slice(-3)} sample`);
    await expect(panel.getByRole("status")).toHaveText("找到 1 位");
    await expect(panel.getByRole("heading", { name })).toBeVisible();
    await expect(panel.locator(".bk-visits > li")).toHaveCount(2);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/booking-search-${testInfo.project.name}.png` });

    // As after five minutes: the server wants to know again who is holding the phone.
    await page.route("**/api/admin/bookings/export", (route) => route.fulfill({ status: 403, json: { ok: false, code: "fresh_passkey", mode: "demo" } }), { times: 1 });
    await panel.getByRole("button", { name: "下載副本給客人" }).click();
    const dialog = page.getByRole("dialog", { name: "確認是你本人" });
    await expect(dialog).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "確認" }).click()]);
    expect(download.suggestedFilename()).toMatch(/^HFD-[0-9A-F]{6}\.txt$/);
    const copy = readFileSync(await download.path(), "utf8");
    for (const part of [name, phone, "起步會抖", "共 2 筆"]) expect(copy).toContain(part);

    // One visit: bike and note. The other visit stays as it was.
    await panel.getByRole("button", { name: /^更正這筆/ }).first().click();
    const one = panel.getByRole("form", { name: "更正車款和備註" });
    await expect(one.getByLabel("備註（選填）")).toHaveValue("起步會抖");
    await one.getByLabel("車型年份").fill("Other 150");
    await page.screenshot({ path: `test-results/booking-correct-visit-${testInfo.project.name}.png` });
    await one.getByRole("button", { name: "更正這筆" }).click();
    await expect(panel.locator(".bk-visits > li").filter({ hasText: "Other 150" })).toHaveCount(1);
    await expect(panel.locator(".bk-visits > li").filter({ hasText: "Sample 125" })).toHaveCount(1);

    // The new number belongs to someone else: said clearly, and nothing happens on "back".
    const taken = phone.replace("0900", "0901");
    expect((await send({ phone: taken, name: `別人${name}`, time: "13:30" })).status()).toBe(201);
    await panel.getByRole("button", { name: "更正稱呼、電話" }).click();
    const all = panel.getByRole("form", { name: "更正稱呼和電話" });
    await expect(all.getByLabel("稱呼")).toHaveValue(name);
    await all.getByLabel("電話").fill(taken);
    await page.screenshot({ path: `test-results/booking-correct-${testInfo.project.name}.png` });
    await all.getByRole("button", { name: "更正 2 筆" }).click();
    const question = panel.getByRole("group", { name: "確認合併" });
    await expect(question).toContainText(`${taken} 已經有 1 筆紀錄，稱呼是「別人${name}」`);
    await question.scrollIntoViewIfNeeded();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/booking-join-${testInfo.project.name}.png` });
    await question.getByRole("button", { name: "返回" }).click();
    await expect(all.getByLabel("電話")).toHaveValue(taken);
    await all.getByLabel("稱呼").fill(`${name}新`);
    await all.getByLabel("電話").fill(phone.replace("0900", "0902"));
    await all.getByRole("button", { name: "更正 2 筆" }).click();
    await expect(panel.getByRole("heading", { name: `${name}新`, exact: true })).toBeVisible();
    await expect(panel.getByRole("status")).toHaveText("找到 1 位");
    await expect(panel.locator(".bk-visits > li")).toHaveCount(2);

    // This time it is the same person.
    await panel.getByRole("button", { name: "更正稱呼、電話" }).click();
    await all.getByLabel("電話").fill(taken);
    await all.getByRole("button", { name: "更正 2 筆" }).click();
    await question.getByRole("button", { name: "是同一位，合併" }).click();
    await expect(panel.locator(".bk-visits > li")).toHaveCount(3);

    await panel.getByRole("button", { name: "客人要求刪除" }).click();
    await expect(panel.getByRole("group", { name: "確認刪除" })).toContainText("全部 3 筆");
    await page.screenshot({ path: `test-results/booking-erase-${testInfo.project.name}.png` });
    await panel.getByRole("button", { name: "確定刪除 3 筆" }).click();
    await expect(panel.getByRole("status")).toContainText("沒有符合的客人");
    await expect(page.getByRole("main")).not.toContainText(name);

    // Many at once: only their number, until the shop asks for the list.
    for (let n = 0; n < 6; n++)
      expect((await send({ phone: `09000${testInfo.project.name.length}000${n}`, time: ["13:30", "14:30", "16:00"][n % 3], name: `多人${name}` })).status()).toBe(201);
    await panel.getByRole("searchbox").fill(`多人${name}`);
    await expect(panel.getByRole("status")).toContainText("有 6 位符合");
    await expect(panel.locator(".bk-list")).toHaveCount(0);
    await panel.getByRole("button", { name: "全部列出" }).click();
    await expect(panel.locator(".bk-list > li")).toHaveCount(6);
    expect(urls.filter((url) => /090\d|sample|%E6%B8%AC/i.test(url))).toEqual([]);
  });

  // On its own page: a full-page screenshot turns touch off, and the page then offers a download instead.
  test("a phone hands the ticket to its share sheet, without the private link", async ({ page, request }, testInfo) => {
    test.skip(!testInfo.project.use.hasTouch, "phones only");
    const data = form({ time: "16:00" });
    expect((await request.post("/api/booking", { data, headers: { "x-forwarded-for": newBookingToken() } })).status()).toBe(201);
    await page.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = async (shared) => {
        const [file] = shared!.files!;
        document.title = `${Object.keys(shared!).join()} ${file.name} ${file.type} ${file.size}`;
      };
    });
    await page.goto(`/booking/status#${data.token}`);
    await page.getByRole("button", { name: "存下預約單" }).click();
    await expect(page).toHaveTitle(/^files HFD-[0-9A-F]{6}\.png image\/png \d{5,}$/);
  });

  test("a wrong link reveals nothing", async ({ page }) => {
    await page.goto(`/booking/status#${newBookingToken()}`);
    await expect(page.getByRole("main").getByRole("status")).toContainText("這條連結無效或已過期");
    await page.goto("/booking/status");
    await expect(page.getByRole("main").getByRole("status")).toContainText("這條連結無效或已過期");
  });
});
