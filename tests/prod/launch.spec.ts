import { expect, test, type Page } from "@playwright/test";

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

test("launch report is private and fails closed", async ({ request, page }, info) => {
  const headers = { Authorization: `Bearer ${process.env.PW_LAUNCH_ADMIN}` };
  for (const path of ["/admin/launch", "/api/admin/launch"]) {
    const base = Number(process.env.PW_PROD_PORT ?? 3117);
    for (const [port, status] of [[base, 401], [base + 1, 503]]) {
      const denied = await request.get(`http://127.0.0.1:${port}${path}`);
      expect(denied.status()).toBe(status);
      expect(await denied.text()).not.toMatch(/material_parts|SUPABASE|journal-photos/);
    }
  }
  const report = await request.get("/api/admin/launch", { headers });
  expect(report.status()).toBe(200);
  expect(report.headers()["cache-control"]).toContain("no-store");
  expect(await report.text()).not.toContain(process.env.PW_LAUNCH_ADMIN);
  expect((await report.json()).checks[0].status).toBe("連線失敗");
  const login = await page.request.post("/api/admin/journal", {
    data: { action: "login", token: process.env.PW_LAUNCH_ADMIN },
  });
  expect(login.ok()).toBe(true);
  await page.goto("/admin/launch");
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
