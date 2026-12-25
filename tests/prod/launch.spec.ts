import { expect, test, type Page } from "@playwright/test";
import { DEAD, DESK, member } from "./desk";

async function checkWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(0);
}

for (const path of ["/journal", "/journal/known-post"]) {
  test(`${path} degrades promptly during database failure`, async ({ page, request }, info) => {
    const start = performance.now();
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("日誌暫時無法讀取");
    const elapsed = Math.round(performance.now() - start);
    console.log(`${path} ${elapsed} ms`);
    expect(elapsed).toBeLessThan(4000);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "日誌暫時無法讀取" })).toBeVisible();
    const booking = page.getByRole("main").getByRole("link", { name: "預約進廠", exact: true });
    await expect(booking).toBeVisible();
    await expect(booking).toHaveAttribute("href", "/booking");
    expect(await booking.evaluate(el => {
      const style = getComputedStyle(el);
      return style.color !== style.backgroundColor && style.backgroundColor !== "rgba(0, 0, 0, 0)";
    })).toBe(true);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
    await checkWidth(page);
    await page.screenshot({ path: `test-results/prod/${path.split("/").pop()}-${info.project.name}.png` });
  });
}

test("launch report is private and fails closed", async ({ request, browser, viewport }, info) => {
  for (const path of ["/admin/launch", "/api/admin/launch"]) {
    // Not signed in, and the right server under a name that is not the desk's own.
    for (const [site, status] of [[DEAD, 401], [DESK, 401], [DESK.replace("desk.localhost", "127.0.0.1"), path.startsWith("/api") ? 503 : 307]] as const) {
      const denied = await request.get(`${site}${path}`, { maxRedirects: 0 });
      expect(denied.status()).toBe(status);
      expect(await denied.text()).not.toMatch(/material_parts|SUPABASE|journal-photos/);
    }
    // The shared token of old opens nothing.
    expect((await request.get(`${DESK}${path}`, { headers: { authorization: `Bearer ${process.env.PW_DESK_KEY}` } })).status()).toBe(401);
  }
  const guest = await browser.newPage({ viewport });
  await guest.goto(`${DESK}/admin`);
  await expect(guest.locator('a[href="/admin/launch"]')).toHaveCount(0);
  await guest.close();
  const { page } = await member(browser, { viewport });
  const report = await page.request.get(`${DESK}/api/admin/launch`);
  expect(report.status()).toBe(200);
  expect(report.headers()["cache-control"]).toContain("no-store");
  expect(await report.text()).not.toContain(process.env.PW_DESK_KEY);
  await page.goto(`${DESK}/admin`);
  await page.getByRole("link", { name: /上線體檢/ }).click();
  await expect(page.getByText("005 · bookings", { exact: true })).toBeVisible();
  await expect(page.getByText("010 · bookings.phone_key", { exact: true })).toBeVisible();
  await expect(page.getByText("001 · material_parts")).toBeVisible();
  await page.locator("summary").click();
  await checkWidth(page);
  await page.screenshot({ path: `test-results/prod/launch-${info.project.name}.png`, fullPage: true });
});

test("public pages omit self ratings and fit the viewport", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const paths = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => new URL(match[1]).pathname);
  expect(paths).toEqual(expect.arrayContaining(["/", "/contact", "/journal", "/booking", "/used-bikes"]));
  for (const path of [...paths, "/journal/known-post"]) {
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status(), path).toBe(200);
    const schemas = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(schemas.length, path).toBeGreaterThan(0);
    for (const schema of schemas) expect(JSON.stringify(JSON.parse(schema)), path).not.toContain("aggregateRating");
    await checkWidth(page);
  }
});

test("posting stays shut to strangers and says so when the database is away", async ({ page, request }) => {
  for (const path of ["/api/admin/vehicles", "/api/admin/devices"])
    for (const [site, status] of [[DEAD, 401], [DEAD.replace("desk.localhost", "127.0.0.1"), 503], [DEAD.replace("desk.", ""), 503]] as const)
      expect((await request.get(`${site}${path}`)).status(), path).toBe(status);
  expect((await request.get("/api/post")).status()).toBe(503); // not the desk's host
  expect((await request.get(`${DEAD}/api/post`)).status()).toBe(401);
  expect((await request.post(`${DEAD}/api/post`, { data: { action: "publish", type: "used", id: "u-0000000000" } })).status()).toBe(401);
  expect((await request.post(`${DEAD}/api/post/photo?type=used&batch=x&day=2026-01-01&photo=x&index=0`, { data: "x" })).status()).toBe(401);
  for (const origin of ["https://elsewhere.example", "null"])
    expect((await request.post(`${DEAD}/api/post/login`, { headers: { origin }, data: { secret: "12345678" } })).status()).toBe(403);
  expect((await request.get("/api/cron/sync")).status()).toBeGreaterThanOrEqual(401);
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /post");

  await page.goto("/post");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await page.getByLabel("代碼").fill("12345678");
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(page.locator(".post-login [role=alert]")).toHaveText("網站暫時沒有回應，請稍後再試。");
  await checkWidth(page);

  // A bike that cannot be looked up is not reported as gone.
  const bike = await request.get("/used-bikes/u-0123456789");
  expect(bike.status()).toBe(200);
  expect(await bike.text()).toContain("車輛資料暫時無法讀取");
});
