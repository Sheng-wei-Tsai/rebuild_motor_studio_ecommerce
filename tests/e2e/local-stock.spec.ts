import { test, expect } from "@playwright/test";

test("local inventory refuses unknown sessions, foreign origins and technicians", async ({
  request,
  baseURL,
}) => {
  const call = (data: object, origin = baseURL!) =>
    request.post("/api/local-stock", { headers: { Origin: origin }, data });
  expect((await call({ action: "read", user: "owner" })).status()).toBe(401);
  expect(
    (await call({ action: "login", user: "tech", pin: "441122" })).status(),
  ).toBe(401);
  expect(
    (
      await call(
        { action: "login", user: "owner", pin: "881122" },
        "https://example.org",
      )
    ).status(),
  ).toBe(403);
  const { token } = await (
    await call({ action: "login", user: "owner", pin: "881122" })
  ).json();
  expect(token).toBeTruthy();
  const payload = {
    action: "receive",
    token,
    fields: {
      ref: "SYM:818*19.7*28-f91",
      model: "FIDDLE 125",
      qty: 2,
      unit_cost: "199.50",
      supplier: "驗收樣本",
      doc_no: "P01",
      request_id: "fixture-receive",
    },
  };
  expect((await call(payload)).ok()).toBeTruthy();
  const again = await (await call(payload)).json();
  expect(again.duplicate).toBe(true);
  expect(
    again.stock.find((s: { ref: string }) => s.ref === "SYM:818*19.7*28-F91")
      .on_hand,
  ).toBe(2);
  await call({ action: "logout", token });
  expect((await call({ action: "read", token })).status()).toBe(401);
});

test("owner can find a model, receive, count, issue, return and verify persistence", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  if (!mobile) await page.setViewportSize({ width: 1440, height: 950 });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const login = async () => {
    await click("店主登入");
    await page.getByLabel("PIN", { exact: true }).fill("881122");
    await click("登入帳本");
    await expect(page.getByText("登出 owner")).toBeVisible();
  };
  await page.goto("/admin/stock");
  const q = page.getByLabel("搜尋材料");
  for (const [brand, term] of [
    ["光陽", "GP 火星塞"],
    ["台鈴", "SUI 來令片"],
    ["三陽", "活力 FX12T5 火星塞"],
  ]) {
    await click(brand);
    await q.fill(term);
    await expect(page.locator(".partLine b").first()).toBeVisible();
  }
  await login();
  const part = page.locator(".partLine").filter({ hasText: "LR7D" }).first();
  async function start(op: string) {
    await part.click();
    await page.getByLabel("庫存操作").selectOption({ label: op });
  }
  async function finish(op: string) {
    await click("確認" + op);
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(
      page.getByRole("status").filter({ hasText: op + "完成" }),
    ).toBeVisible();
  }
  await start("進貨");
  await page.getByLabel("數量", { exact: true }).fill("6");
  await page.getByLabel("單位進價").fill("120");
  await page.getByLabel("供應商").fill("測試供應商");
  await page.getByLabel("進貨單號").fill("TEST-" + info.project.name);
  await finish("進貨");
  await start("盤點");
  await page.getByLabel("實盤數量").fill("5");
  await page.getByLabel("盤點原因").fill("測試盤差");
  await finish("盤點");
  await start("開工單");
  await page
    .getByLabel("工單號", { exact: true })
    .fill("WO-" + info.project.name);
  await finish("開工單");
  await page
    .getByRole("combobox", { name: "未結工單", exact: true })
    .selectOption("WO-" + info.project.name);
  await expect(page.locator(".partLine b")).toHaveCount(3);
  await start("領料");
  await finish("領料");
  await expect(part).toContainText("4 件");
  await start("退料");
  await finish("退料");
  await start("結案");
  await finish("結案");
  await page.reload();
  await expect(page.getByText("登出 owner")).toHaveCount(0);
  await login();
  await q.fill("活力 FX12T5");
  await expect(part).toContainText("5 件");
  await expect(page.locator(".desk")).toContainText("$120");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    scale: "css",
    style: "nextjs-portal{display:none}",
    path: "screenshots/stock-" + (mobile ? "390" : "1440") + ".png",
  });
  await start("進貨");
  await page.screenshot({
    scale: "css",
    style: "nextjs-portal{display:none}",
    path: "screenshots/stock-receive-" + (mobile ? "390" : "1440") + ".png",
  });
  await click("關閉");
  await click("異動紀錄");
  await q.fill("WO-" + info.project.name);
  await expect(page.locator(".movement")).toHaveCount(4);
  await click("登出 owner");
  await expect(page.locator(".movement")).toHaveCount(0);
});
