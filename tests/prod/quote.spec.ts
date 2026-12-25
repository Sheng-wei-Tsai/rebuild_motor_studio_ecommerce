import { expect, test } from "@playwright/test";

test("the quote page is closed to visitors, off without a token, and works for the shop", async ({ page, request }) => {
  const signedOut = await request.get("/api/admin/quote");
  expect(signedOut.status()).toBe(401);
  expect(signedOut.headers()["cache-control"]).toContain("no-store");
  const off = `http://127.0.0.1:${Number(process.env.PW_PROD_PORT ?? 3117) + 1}`;
  expect((await request.get(`${off}/api/admin/quote`)).status()).toBe(503);

  const response = await request.get("/api/admin/quote", { headers: { authorization: `Bearer ${process.env.PW_LAUNCH_ADMIN}` } });
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect((await response.json()).catalog.places.length).toBeGreaterThan(200);
  // The page keeps its own copy, but has to ask here again before using it.
  const etag = response.headers().etag;
  expect((await request.get("/api/admin/quote", { headers: { authorization: `Bearer ${process.env.PW_LAUNCH_ADMIN}`, "if-none-match": etag } })).status()).toBe(304);
  expect((await request.get("/api/admin/quote", { headers: { "if-none-match": etag } })).status()).toBe(401);

  await page.goto(`${off}/admin/quote`);
  await expect(page.getByText("後台尚未設定登入權杖")).toBeVisible();
  await page.goto("/admin/quote");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.getByLabel("店主權杖").fill(process.env.PW_LAUNCH_ADMIN!);
  await page.getByRole("button", { name: "登入" }).click();
  await expect(page.getByRole("searchbox", { name: "車款、零件或料號" })).toBeVisible();
});
