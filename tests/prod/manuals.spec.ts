import { expect, test } from "@playwright/test";

// The production servers point at an unreachable database on purpose.
test("the service library is closed to visitors and open to the shop, database or not", async ({ page, request }) => {
  expect((await request.get("/api/admin/manuals")).status()).toBe(401);
  expect((await request.get("/api/cron/manual-sources")).status()).not.toBe(200);
  expect((await request.get(`http://127.0.0.1:${Number(process.env.PW_PROD_PORT ?? 3117) + 1}/api/admin/manuals`)).status()).toBe(503);

  const response = await request.get("/api/admin/manuals", { headers: { authorization: `Bearer ${process.env.PW_LAUNCH_ADMIN}` } });
  const data = await response.json();
  expect(data).toMatchObject({ ok: true, storage: false });
  expect(data.facts.length).toBeGreaterThan(1000);

  await page.goto("/admin/manuals");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await expect(page.getByLabel("店主權杖")).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});
