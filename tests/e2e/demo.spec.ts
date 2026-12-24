import { prepareShop } from "./workshop";
import { expect, test } from "@playwright/test";

test("owner can review materials and record an inventory sale", async ({
  page,
}) => {
  await page.goto("/admin/materials");
  await page.getByRole("button", { name: "以店主身分登入" }).click();

  await expect(
    page.getByRole("heading", { name: /材料庫存後台/ }),
  ).toBeVisible();
  await expect(
    page.locator("article").filter({ hasText: "HFD-SYM-BRK-001" }).first(),
  ).toBeVisible();
  await expect(page.getByText("規格與叫貨").first()).toBeVisible();
  await expect(page.getByText(/僅剩 1/).first()).toBeVisible();

  await page
    .getByLabel("材料", { exact: true })
    .selectOption("universal-wurth-10w40");
  await page.getByLabel("數量").fill("1");
  await page.getByLabel("工單號").fill("SO-E2E-001");
  await page.getByRole("button", { name: "登記銷售" }).click();

  await expect(page.getByRole("status")).toContainText(/銷售已登記/);
  await expect(page.getByText("每週銷售報表", { exact: true })).toBeVisible();
});

test("LINE mock stays isolated and supports opt-out and logout", async ({
  page,
  request,
}) => {
  await page.goto("/garage");
  await page.getByRole("button", { name: /模擬車主登入/ }).click();
  await page.getByText("模擬綁定 LINE").click();
  await page.getByRole("switch").click();
  await page.getByLabel("目前里程").fill("13000");
  await page.getByText("更新里程", { exact: true }).click();
  await expect(page.getByText(/好發達提醒您/)).toBeVisible();
  const other = await request.post("/api/demo/line", {
    data: { action: "read" },
  });
  expect(await other.json()).toEqual({ member: null });
  await page.reload();
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByText("登出並清除").click();
  await expect(page.getByText(/模擬車主登入/)).toBeVisible();
});

test("public workshop exposes only summary fields", async ({
  page,
  request,
}) => {
  await prepareShop(request);
  await page.goto("/workshop");
  await expect(page.getByText(/預估等候/)).toBeVisible();
  const summary = await (await request.get("/api/demo/shop")).json();
  expect(Object.keys(summary).sort()).toEqual([
    "bays",
    "history",
    "quiet",
    "revision",
    "states",
    "wait",
    "waiting",
  ]);
  expect((await request.get("/api/admin/materials")).status()).toBe(403);
  expect(
    (await request.post("/api/admin/materials/sale", { data: {} })).status(),
  ).toBe(403);
});

test("parts receipt survives refresh in the demo session", async ({ page }) => {
  await page.goto("/admin/materials");
  await page.getByRole("button", { name: "以店主身分登入" }).click();
  await page.getByRole("button", { name: "進貨", exact: true }).click();
  await page.getByLabel("數量").fill("2");
  await page.getByRole("button", { name: "登記進貨" }).click();
  await expect(page.getByRole("status")).toContainText("目前庫存 18");
  await page.reload();
  await expect(page.getByText("現有 18", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /需要叫貨/ }).click();
  await page.getByText(/LINE 叫料清單/).click();
  await expect(page.locator("details[open] p").first()).toBeVisible();
});

test("workshop separates owner controls from the visitor view and syncs completion", async ({
  page,
  browser,
}, info) => {
  await prepareShop(page.request);
  if (info.project.name === "mobile") {
    await page.goto("/admin");
    await expect(page.getByRole("button", { name: "新增來車" })).toBeVisible();
    await page.getByRole("link", { name: /查看車主看到的畫面/ }).click();
    await expect(page.getByText(/預估等候/)).toBeVisible();
    await expect(page.getByRole("button", { name: "新增來車" })).toHaveCount(0);
    await prepareShop(page.request, true);
    return;
  }
  const visitor = await browser.newPage();
  try {
    await page.goto("/admin");
    await expect(page.getByText(/排隊 2 台/)).toBeVisible();
    await visitor.goto("/workshop");
    await expect(visitor.getByText(/排隊 2 台/)).toBeVisible();
    await page
      .getByRole("button", { name: "完工", exact: true })
      .first()
      .click();
    await expect(visitor.getByText(/排隊 1 台/)).toBeVisible({
      timeout: 11000,
    });
    const summary = await (await page.request.get("/api/demo/shop")).json();
    await expect(visitor.getByText(/預估等候/).locator("strong")).toHaveText(String(summary.wait), { timeout: 12000 });
  } finally {
    await visitor.close();
    await prepareShop(page.request, true);
  }
});
