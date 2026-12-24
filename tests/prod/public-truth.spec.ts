import { expect, test, type Page } from "@playwright/test";

const DEMO_PAGES = [
  "/workshop", "/garage", "/orders", "/tech", "/line",
  "/admin/orders", "/admin/materials", "/admin/materials/labels", "/admin/insights",
];
const RETIRED = ["/used-bikes/vespa-px150e-1978", "/used-bikes/yamaha-dt-125-1984"];
// Prices, wait times, sample stock and the guessed LINE ID must not reach visitors,
// neither as text nor inside the serialized page data.
const UNCONFIRMED = /prototype|NT\$|候時|預估等候|模擬|示範|@haofada|line\.me|priceTwd|陳先生|Sarah Lin/i;

const internalLinks = (page: Page) =>
  page.locator("a[href]").evaluateAll((links) =>
    links
      .map((a) => new URL((a as HTMLAnchorElement).href))
      .filter((url) => url.origin === location.origin)
      .map((url) => url.pathname + url.search),
  );

async function fits(page: Page, path: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
}

test("simulated pages, demo APIs and retired listings are 404", async ({ request }) => {
  for (const path of [...DEMO_PAGES, ...RETIRED]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text(), path).not.toMatch(/模擬|排隊|HFD-SYM|prototype/i);
  }
  // Client navigations fetch page data, where Next reports a 404 in the body
  // rather than the status. No simulated content may come with it.
  for (const path of DEMO_PAGES) {
    const data = await (await request.get(path, { headers: { RSC: "1" } })).text();
    expect(data, path).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(data, path).not.toMatch(/模擬|排隊|HFD-/);
  }
  expect((await request.get("/api/demo/shop")).status()).toBe(404);
  for (const path of ["/api/demo/shop", "/api/demo/line"])
    for (const action of ["reset", "login", "join"]) {
      const response = await request.post(path, { data: { action } });
      expect(response.status(), path).toBe(404);
      expect(response.headers()["set-cookie"]).toBeUndefined();
    }
});

test("every sitemap page is truthful, fits the screen and has no dead internal link", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const paths = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => new URL(m[1]).pathname);
  expect(paths).toEqual(expect.arrayContaining(["/", "/used-bikes", "/new", "/shop", "/services", "/check", "/guide"]));
  for (const path of paths) expect(DEMO_PAGES).not.toContain(path);

  const links = new Set<string>();
  for (const path of paths) {
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status(), path).toBe(200);
    expect((await response!.text()).match(UNCONFIRMED)?.[0], path).toBeUndefined();
    for (const link of await internalLinks(page)) links.add(link);
    await fits(page, path);
  }
  for (const text of [await (await request.get("/llms.txt")).text(), await (await request.get("/robots.txt")).text(), sitemap])
    expect(text.match(UNCONFIRMED)?.[0]).toBeUndefined();

  expect(links.size).toBeGreaterThan(20);
  for (const link of links) expect((await request.get(link)).status(), link).toBeLessThan(400);
});

test("menu, help widget, check result and owner desk link only to live pages", async ({ page, request }, info) => {
  const links = new Set<string>();
  const collect = async () => {
    for (const link of await internalLinks(page)) links.add(link);
  };
  await page.goto("/");
  await page.getByRole("button", { name: info.project.name === "390" ? "選單" : "更多" }).click();
  await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "二手車" })).toBeVisible();
  await collect();
  if (info.project.name === "390") await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "開啟常見問題" }).click();
  await expect(page.getByRole("dialog", { name: "常見問題" })).toBeVisible();
  await collect();
  await fits(page, "help widget");

  await page.goto("/check");
  await page.getByRole("button", { name: "偉士牌", exact: true }).click();
  await page.getByRole("checkbox", { name: "冷車難發／發不動" }).check();
  await page.getByRole("button", { name: "查規格與可能原因" }).click();
  await expect(page.locator('.check-cta a[href^="tel:"]')).toBeVisible();
  await collect();

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "店主工作台" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/模擬|示範|排隊/);
  await collect();
  await fits(page, "/admin");

  for (const link of links) {
    expect(DEMO_PAGES, link).not.toContain(link);
    expect((await request.get(link)).status(), link).toBeLessThan(400);
  }
});

test("used bike page offers the shop, real cases and an inquiry", async ({ page }, info) => {
  await page.goto("/used-bikes");
  await expect(page.getByText("目前庫存請洽門市")).toBeVisible();
  await expect(page.getByRole("link", { name: /偉士牌 GTS300 大保養/ })).toBeVisible();
  await page.screenshot({ path: `test-results/prod/used-bikes-${info.project.name}.png`, fullPage: true });
  await page.getByRole("link", { name: "詢問老偉士整修" }).click();
  await expect(page.getByLabel("服務項目")).toHaveValue("vespa-specialist");
});
