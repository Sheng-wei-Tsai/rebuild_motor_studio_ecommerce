import { expect, test } from "@playwright/test";
import { DEAD, DESK, member } from "./desk";

test("the quote page is closed to visitors, and works for the shop", async ({ request, browser, viewport }) => {
  const signedOut = await request.get(`${DEAD}/api/admin/quote`);
  expect(signedOut.status()).toBe(401);
  expect(signedOut.headers()["cache-control"]).toContain("no-store");
  expect((await request.get(`${DEAD.replace("desk.localhost", "127.0.0.1")}/api/admin/quote`)).status()).toBe(503);

  const { page } = await member(browser, { viewport });
  const response = await page.request.get(`${DESK}/api/admin/quote`);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect((await response.json()).bikes.length).toBeGreaterThan(200);
  await page.getByRole("button", { name: "登出" }).click();
  await expect(page.getByRole("button", { name: "刷臉或按指紋登入" })).toBeVisible();

  await page.goto(`${DESK}/admin/quote`);
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.getByRole("button", { name: "刷臉或按指紋登入" }).click();
  await expect(page.getByRole("searchbox", { name: "車款或型式代碼" })).toBeVisible();
});
