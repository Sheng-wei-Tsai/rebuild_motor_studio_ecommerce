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
      ref: "SYM:gtx7a-bs",
      model: "JET SL FKB12T2",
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
    again.stock.find((s: { ref: string }) => s.ref === "SYM:GTX7A-BS")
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
    ["台鈴", "SUI 火星塞"],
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
    path: "test-results/stock-" + (mobile ? "390" : "1440") + ".png",
  });
  await start("進貨");
  await page.screenshot({
    scale: "css",
    style: "nextjs-portal{display:none}",
    path: "test-results/stock-receive-" + (mobile ? "390" : "1440") + ".png",
  });
  await click("關閉");
  await click("異動紀錄");
  await q.fill("WO-" + info.project.name);
  await expect(page.locator(".movement")).toHaveCount(4);
  await click("登出 owner");
  await expect(page.locator(".movement")).toHaveCount(0);
});

test("owner compares offers and replenishes to target", async ({
  page,
}, info) => {
  const mobile = info.project.name === "mobile";
  if (!mobile) await page.setViewportSize({ width: 1440, height: 950 });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/admin/stock");
  await expect(page.getByRole("button", { name: "海外參考" })).toHaveCount(0);
  expect((await page.request.get("/api/parts-reference")).status()).toBe(404);
  const q = page.getByLabel("搜尋材料");
  await click("店主登入");
  await page.getByLabel("PIN", { exact: true }).fill("881122");
  await click("登入帳本");
  await expect(page.getByText("登出 owner")).toBeVisible();
  await q.fill(mobile ? "KYMCO 08401-08-2" : "SUZUKI CPR7EA-9");
  const part = page.locator("button.partLine").first();
  const dialog = page.getByRole("dialog");
  async function choose(label: string) {
    await part.click();
    await dialog.getByLabel("庫存操作").selectOption({ label });
  }
  async function save(label: string) {
    await click("確認" + label);
    await expect(dialog).toBeHidden();
  }
  await choose("補貨設定");
  await dialog.getByLabel("安全量").fill("2");
  await dialog.getByLabel("目標量").fill("1");
  await click("確認補貨設定");
  await expect(dialog.getByRole("alert")).toContainText("目標量");
  await dialog.getByLabel("目標量").fill("8");
  await save("補貨設定");
  for (const [supplier, price] of [
    ["測試甲行", "180"],
    ["測試乙行", "145"],
  ]) {
    await choose("登錄報價");
    await dialog.getByLabel("供應商").fill(supplier);
    await dialog.getByLabel("單位報價").fill(price);
    await save("登錄報價");
  }
  await page.getByRole("button", { name: /低庫存補貨/ }).click();
  await expect(page.locator(".buyRow")).toContainText("補 8 件");
  await expect(page.locator(".buyRow")).toContainText("測試乙行 · 估計 $1,160");
  const shot = async (name: string) =>
    page.screenshot({
      scale: "css",
      style: "nextjs-portal{display:none}",
      path: "test-results/" + name + "-" + (mobile ? "390" : "1440") + ".png",
    });
  await shot("restock");
  // A work order for another bike must not leave the part to be bought without its rows.
  const orders = page.getByLabel("未結工單");
  await orders.selectOption("OLD-" + info.project.name);
  await click("比價與進貨");
  await expect(dialog.locator(".offers strong").first()).toContainText(
    "測試乙行",
  );
  await dialog.getByRole("button", { name: "關閉" }).click();
  await expect(orders).toHaveValue("");
  await click("比價與進貨");
  await expect(dialog.locator(".offers strong").first()).toContainText(
    "測試乙行",
  );
  await expect(dialog.getByLabel("數量", { exact: true })).toHaveValue("8");
  await shot("prices");
  await dialog.getByLabel("供應商").fill("測試乙行");
  await dialog.getByLabel("單位進價").fill("155");
  await dialog.getByLabel("進貨單號").fill("test-replenish");
  await save("進貨");
  await expect(page.locator(".buyRow")).toHaveCount(0);
  await part.click();
  await expect(dialog.locator(".offers strong").first()).toContainText("$155");
});
test("an old part number can be counted and sold off, never bought", async ({
  page,
}, info) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const dialog = page.getByRole("dialog");
  const old = page.locator("button.partLine", { hasText: "OLD-TEST-01" });
  await page.goto("/admin/stock");
  await expect(page.locator(".metrics")).toContainText("1,378");
  await page.getByLabel("搜尋材料").fill("OLD-TEST-01");
  await expect(old).toHaveCount(0); // the public catalog does not know it
  await click("店主登入");
  await page.getByLabel("PIN", { exact: true }).fill("881122");
  await click("登入帳本");
  await page.getByLabel("搜尋材料").fill("OLD-TEST-01");
  await expect(old).toContainText("舊料號，只盤點與出清");
  const have = Number((await old.innerText()).match(/(\d+) 件/)![1]);

  await old.click();
  await expect(dialog).toContainText("不在台灣原廠目錄");
  await expect(dialog.getByLabel("庫存操作").locator("option")).toHaveText([
    "盤點",
    "出清",
    "退料",
    "結案",
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    scale: "css",
    style: "nextjs-portal{display:none}",
    path: "test-results/stock-old-" + info.project.name + ".png",
  });
  await dialog.getByLabel("庫存操作").selectOption({ label: "出清" });
  await dialog.getByLabel("未結工單號").selectOption("OLD-" + info.project.name);
  await dialog.getByLabel("數量", { exact: true }).fill("1");
  await dialog.getByLabel("出清原因").fill("舊品出清");
  await click("確認出清");
  await expect(dialog).toBeHidden();
  await expect(old).toContainText(`${have - 1} 件`);

  // Its work order was opened for a model the catalog no longer has: it can still be closed.
  await page
    .getByRole("combobox", { name: "未結工單", exact: true })
    .selectOption("OLD-" + info.project.name);
  await expect(old).toBeVisible();
  await click("結案 OLD-" + info.project.name);
  await expect(page.getByRole("status")).toContainText("結案完成");
});

test("stock desk stays Taiwan-only", async ({ page, request }) => {
  await page.goto("/admin/stock");
  await expect(page.getByRole("button", { name: "海外參考" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "本地目錄" })).toHaveCount(0);
  expect((await request.get("/api/parts-reference")).status()).toBe(404);
});
