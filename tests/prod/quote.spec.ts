import { expect, test, type Page } from "@playwright/test";
import { confirm, DEAD, DESK, member, sql } from "./desk";

const field = (page: Page) => page.getByRole("searchbox", { name: "車款、零件或料號" });
const enter = (page: Page) => page.getByRole("button", { name: "刷臉或按指紋登入" });
/** What of the catalogue is still in this browser. */
const kept = (page: Page) => page.evaluate(async () => (await caches.keys()).length);
/** The page asks the server again at the next touch once a minute has passed. */
const aMinuteLater = (page: Page) => page.evaluate(() => {
  const now = Date.now;
  Date.now = () => now() + 61_000;
});

test("the quote page is closed to visitors, and works for the shop", async ({ request, browser, viewport }) => {
  const signedOut = await request.get(`${DEAD}/api/admin/quote`);
  expect(signedOut.status()).toBe(401);
  expect(signedOut.headers()["cache-control"]).toContain("no-store");
  expect((await request.get(`${DEAD.replace("desk.localhost", "127.0.0.1")}/api/admin/quote`)).status()).toBe(503);

  const { page } = await member(browser, { viewport });
  const response = await page.request.get(`${DESK}/api/admin/quote`);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect((await response.json()).catalog.places.length).toBeGreaterThan(200);
  // The page keeps its own copy, but has to ask here again before using it.
  const headers = { "if-none-match": response.headers().etag };
  expect((await page.request.get(`${DESK}/api/admin/quote`, { headers })).status()).toBe(304);
  expect((await request.get(`${DESK}/api/admin/quote`, { headers })).status()).toBe(401);

  // Searching works under the content policy of the owner's pages, which stops nothing here.
  await page.addInitScript(() => {
    window.refused = [];
    document.addEventListener("securitypolicyviolation", (e) => window.refused.push(`${e.effectiveDirective} ${e.blockedURI}`));
  });
  const answer = (await page.goto(`${DESK}/admin/quote`))!;
  expect(answer.headers()["content-security-policy"]).toContain("'nonce-");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await field(page).fill("活力 火星塞");
  await expect(page.locator("#qx-found mark").first()).toBeVisible();
  await page.goto(`${DESK}/admin/stock`);
  await expect(async () => {
    await page.getByLabel("搜尋材料").fill("");
    await page.getByLabel("搜尋材料").fill("迪爵火星塞");
    await expect(page.locator("button.partLine mark").first()).toBeVisible({ timeout: 500 });
  }).toPass();
  expect(await page.evaluate(() => window.refused)).toEqual([]);

  // Signed out on another page: nothing of the catalogue stays behind.
  expect(await kept(page)).toBe(1);
  await page.goto(`${DESK}/admin`);
  await page.getByRole("button", { name: "登出" }).click();
  await expect(enter(page)).toBeVisible();
  await expect.poll(() => kept(page)).toBe(0);
  await page.goto(`${DESK}/admin/quote`);
  await expect(enter(page)).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await enter(page).click();
  await expect(field(page)).toBeVisible();
});

test("the catalogue goes when the sign-in runs out, and when another phone turns this one off", async ({ browser, viewport }) => {
  const { page, name } = await member(browser, { viewport });
  const again = page.getByRole("region", { name: "重新登入" });
  await page.goto(`${DESK}/admin/quote`);
  await expect(field(page)).toBeVisible();
  expect(await kept(page)).toBe(1);

  await sql(`update public.admin_sessions set idle_expires_at = now() - interval '1 minute' where person_id in (select id from public.admin_people where name = '${name}')`);
  await aMinuteLater(page);
  await field(page).fill("火");
  await expect(again).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  expect(await kept(page)).toBe(0);
  await enter(page).click();
  await expect(field(page)).toBeVisible();
  expect(await kept(page)).toBe(1);

  const other = await member(browser, { viewport });
  await other.page.goto(`${DESK}/admin/access`);
  const plate = other.page.getByRole("region", { name });
  await plate.getByRole("button", { name: "停用" }).click();
  await plate.getByRole("button", { name: "確定停用" }).click();
  await confirm(other);
  await expect(other.page.getByRole("status")).toContainText("已經停用");
  await aMinuteLater(page);
  await field(page).fill("火星塞");
  await expect(again).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  expect(await kept(page)).toBe(0);
  await page.reload();
  await expect(enter(page)).toBeVisible();
  expect(await kept(page)).toBe(0);
});
