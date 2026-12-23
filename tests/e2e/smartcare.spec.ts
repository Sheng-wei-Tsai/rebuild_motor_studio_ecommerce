import { prepareShop } from "./workshop";
import { test, expect } from "@playwright/test";

test.beforeEach(async ({ request }) => prepareShop(request, true));

test("server rejects ungranted roles and trims each role's data", async ({
  page,
}) => {
  const post = (data: object) => page.request.post("/api/demo/line", { data });
  const rider = await (await post({ action: "login" })).json();
  expect(rider.role).toBe("rider");
  expect(rider).not.toHaveProperty("store");
  expect(rider).not.toHaveProperty("insights");
  // Owner and technician were never granted: no data, no actions.
  const owner = await post({
    action: "read",
    as: "owner",
    insightDays: 90,
    stockView: true,
  });
  expect(await owner.json()).toMatchObject({ member: null, needRole: true });
  const denied = await post({
    action: "order",
    as: "owner",
    demoId: rider.demoId,
    command: { op: "cancel", id: "HFD-1001", version: 1 },
  });
  expect(denied.status()).toBe(403);
  // A rider cannot act as the shop even with a valid demo id.
  const riderCancel = await post({
    action: "order",
    demoId: rider.demoId,
    command: { op: "cancel", id: "HFD-1001", version: 1 },
  });
  expect(riderCancel.status()).toBe(403);
  expect((await riderCancel.json()).problem).toMatch(/車主身分無法/);
  expect((await post({ action: "read", as: "admin" })).status()).toBe(400);

  await post({
    action: "order",
    demoId: rider.demoId,
    command: { op: "approve", id: "HFD-1001", version: 1 },
  });
  await post({ action: "bind" });
  await post({ action: "subscribe" });
  const tech = await (
    await post({ action: "login", as: "tech", stockView: true })
  ).json();
  const text = JSON.stringify(tech);
  expect(tech).not.toHaveProperty("member");
  expect(text).not.toMatch(/NT\$|0900|好發達提醒|inbox|customer/);
  expect(tech.book.orders).toHaveLength(1);
  const shop = await (
    await post({
      action: "login",
      as: "owner",
      stockView: true,
      insightDays: 30,
    })
  ).json();
  expect(shop.customer.phone).toBe("09**-***-158");
  expect(shop.member.inbox).toEqual([]);
  expect(shop.replenish.rows.length).toBeGreaterThan(30);
  // Millisecond timestamps may contain a ten-digit phone-like substring.
  expect(JSON.stringify(shop.insights)).not.toMatch(/(?<!\d)09\d{8}(?!\d)/);
  for (const row of [...shop.insights.customers.top, ...shop.insights.customers.atRisk]) {
    expect(row.phone).toMatch(/^09\*\*-\*\*\*-\d{3}$/);
  }
});

test("reminder → LINE booking → check-in → pick → delivery → new cycle", async ({
  page,
}) => {
  const click = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: typeof name === "string" }).click();
  await page.goto("/line");
  await click("使用模擬帳號登入");
  await click("模擬綁定 LINE");
  await page.getByRole("switch").click();
  await expect(page.getByText(/好發達提醒您/)).toBeVisible();
  await click("一鍵預約換油");
  await expect(page.getByText(/已預約換油/)).toBeVisible();

  await page.goto("/admin/orders");
  await click("以店主身分登入");
  await expect(page.getByText("09**-***-158")).toBeVisible();
  await click("報到建立工單");
  await expect(page.getByText(/已報到 · HFD-1001/)).toBeVisible();

  await page.goto("/orders");
  await page.getByRole("checkbox").check();
  await click("同意報價");
  await expect(page.getByText("已同意報價", { exact: true })).toBeVisible();

  await page.goto("/tech");
  await click("以技師身分登入");
  await click("模擬掃碼");
  await click("確認領料");
  await expect(page.getByText(/已領 1 \/ 1/)).toBeVisible();
  await click("開始施工");
  await click("完工待取車");
  await expect(page.getByText("可取車", { exact: true })).toBeVisible();

  await page.goto("/admin/orders");
  await click("確認交車");
  await expect(page.getByText("已交車", { exact: true })).toBeVisible();

  await page.goto("/garage");
  const flow = page.getByRole("list", { name: "保養流程" });
  await expect(flow.locator('[aria-current="step"]')).toHaveText("新週期");
  await expect(page.getByText("目標 13860 km")).toBeVisible();
  await expect(page.getByText(/更換機油 × 1、傳動清潔 × 1/)).toBeVisible();

  await page.goto("/admin/materials");
  await expect(page.locator("#replenish")).toBeVisible();
  const row = page
    .locator("#replenish [role=row]")
    .filter({ has: page.getByRole("button", { name: /^建立採購單/ }) })
    .first();
  await row.getByRole("button").click();
  await expect(
    page.getByRole("status").filter({ hasText: "模擬採購單" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /PO-101 .* 到貨入庫/ }).click();
  await expect(page.getByText(/PO-101 已到貨入庫/)).toBeVisible();

  await page.goto("/admin/insights");
  await expect(page.getByText("回店率")).toBeVisible();
  await expect(page.getByRole("table", { name: "流失風險車主" })).toContainText(
    "○",
  );
});
