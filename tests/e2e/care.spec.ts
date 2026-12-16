import { test, expect } from "@playwright/test";
test("rider opts in, books in LINE, owner sees slot and cancellation, demo stays isolated", async ({
  page,
  request,
}) => {
  await page.goto("/line");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("使用模擬帳號登入");
  await click("模擬綁定 LINE");
  await page.getByRole("switch").click();
  await expect(page.getByText(/好發達提醒您/)).toBeVisible();
  const slot = await page.getByLabel("保養時段").inputValue();
  await click("一鍵預約換油");
  await expect(page.getByText(/已預約換油/)).toContainText(slot);
  const read = await page.request.post("/api/demo/line", {
    data: { action: "read" },
  });
  const { demoId } = await read.json();
  const stale = await page.request.post("/api/demo/line", {
    data: { action: "reserve", index: 0, slot, demoId, version: 0 },
  });
  expect(stale.status()).toBe(409);
  await request.post("/api/demo/line", { data: { action: "login" } });
  const other = await request.post("/api/demo/line", {
    data: { action: "cancelSlot", index: 0, slot, demoId, version: 1 },
  });
  expect(other.status()).toBe(409);
  expect(JSON.stringify(await other.json())).not.toContain(demoId);
  await page.goto("/admin/insights");
  await click("以店主身分登入");
  await expect(page.locator("main time")).toContainText(slot);
  await click("近 90 天");
  await expect(page.getByText(/提醒\s*450/)).toBeVisible();
  await page.goto("/line");
  await click("取消預約");
  await expect(page.getByLabel("保養時段")).toBeVisible();
  await page.goto("/admin/insights");
  await expect(page.getByText(/目前沒有待到店/)).toBeVisible();
  await page.goto("/garage");
  await click("Vespa Sprint 150");
  await page.getByText("到 LINE 一鍵預約 →").click();
  await expect(page.getByLabel("預約車輛")).toHaveValue("1");
});
