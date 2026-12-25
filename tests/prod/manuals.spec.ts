import { expect, test } from "@playwright/test";
import { DEAD, DESK, member } from "./desk";

test("the service library is closed to visitors and open to the shop", async ({ page, request, browser, viewport }) => {
  expect((await request.get(`${DEAD}/api/admin/manuals`)).status()).toBe(401);
  expect((await request.get("/api/cron/manual-sources")).status()).not.toBe(200);
  expect((await request.get(`${DEAD.replace("desk.localhost", "127.0.0.1")}/api/admin/manuals`)).status()).toBe(503);

  const phone = await member(browser, { viewport });
  const data = await (await phone.page.request.get(`${DESK}/api/admin/manuals`)).json();
  expect(data).toMatchObject({ ok: true, storage: true });
  expect(data.facts.length).toBeGreaterThan(1000);

  await page.goto("/admin/manuals");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await expect(page.getByRole("button", { name: "刷臉或按指紋登入" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});
