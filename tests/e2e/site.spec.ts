import { expect, test } from "@playwright/test";

test("home page exposes primary navigation and CTAs", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /騎得順心/ })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /立即預約/ })).toBeVisible();
  await expect(main.getByRole("link", { name: /瀏覽二手車/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
});

test("used bike listing links to a detail page", async ({ page }) => {
  await page.goto("/used-bikes");

  await page.getByRole("link", { name: /偉士 PX150E/ }).click();
  await expect(page).toHaveURL(/\/used-bikes\/vespa-px150e-1978/);
  await expect(
    page.getByRole("heading", { name: /偉士 PX150E/ }),
  ).toBeVisible();
  await expect(page.getByText(/NT\$/)).toBeVisible();
});

test("service choice carries into a local-only phone booking summary", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /日常保養/ }).click();
  await expect(page.getByLabel("服務項目")).toHaveValue("maintenance");
  await expect(page.getByRole("button", { name: /開啟 LINE/ })).toHaveCount(0);
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" || request.url().includes("Sample125"))
      posts.push(request.url());
  });
  await page.getByLabel("品牌").selectOption({ label: "三陽" });
  await page.getByLabel("車型年份").fill("Sample125");
  await page.getByLabel("希望日期").selectOption({ index: 1 });
  await page.getByLabel("希望時段").selectOption("10:00");
  await page.getByRole("button", { name: "整理預約需求" }).click();
  await expect(page.getByRole("status")).toContainText("Sample125");
  await expect(page.getByRole("status")).toContainText("尚未送出預約");
  await expect(page.getByRole("status").locator("a")).toHaveAttribute(
    "href",
    /^tel:/,
  );
  await expect(page.locator("input")).toHaveCount(1);
  expect(posts).toEqual([]);
});

test("workshop slide links directly to its case", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "下一張" }).click();
  await page.getByRole("link", { name: /看維修紀錄/ }).click();
  await expect(page.getByRole("dialog", { name: /化油器/ })).toBeVisible();
});

test("booking validation response excludes customer details", async ({
  request,
}) => {
  const response = await request.post("/api/booking", {
    data: {
      serviceId: "maintenance",
      brandId: "sym",
      model: "Sample",
      date: "2027-01-20",
      time: "10:00",
      name: "Test",
      phone: "0900000000",
      lineId: "@example",
    },
  });
  expect(await response.json()).toEqual({ ok: true });
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("LINE widget opens and responds to a quick reply", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /開啟 LINE/ }).click();
  await expect(page.getByRole("dialog", { name: /LINE 客服/ })).toBeVisible();
  await page.getByRole("button", { name: /營業時間/ }).click();
  await expect(page.getByText(/週一/)).toBeVisible();
});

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

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("booking fields cannot be submitted into the URL", async ({ page }) => {
    await page.goto("/booking");
    await expect(page.locator("form")).toHaveCount(0);
    await page.getByLabel("服務項目").selectOption("maintenance");
    await page.getByLabel("品牌").selectOption({ label: "三陽" });
    await page.getByLabel("希望時段").selectOption("10:00");
    await page.getByLabel("車型年份").fill("Sample125");
    await page.getByLabel("車型年份").press("Enter");
    await page.getByRole("button", { name: "整理預約需求" }).click();
    await expect(page).toHaveURL(/\/booking$/);
    await expect(page.locator('main a[href^="tel:"]')).toBeVisible();
  });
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
  if (info.project.name === "mobile") {
    await page.goto("/admin");
    await expect(page.getByRole("button", { name: "新增來車" })).toBeVisible();
    await page.getByRole("link", { name: /查看車主看到的畫面/ }).click();
    await expect(page.getByText(/預估等候/)).toBeVisible();
    await expect(page.getByRole("button", { name: "新增來車" })).toHaveCount(0);
    return;
  }
  const visitor = await browser.newPage();
  try {
    await page.goto("/admin");
    await page.getByText("重設示範").click();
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
    await expect(visitor.getByText(/預估等候/)).toContainText("28");
  } finally {
    await visitor.close();
    // Restore two free bays after resetting the shared demo queue.
    let floor = await (await page.request.get("/api/demo/shop")).json();
    for (const bay of [0, 0, 1]) {
      const response = await page.request.post("/api/demo/shop", {
        data: { action: "finish", bay, revision: floor.revision },
      });
      expect(response.ok()).toBeTruthy();
      floor = await response.json();
    }
    expect(floor.states).toEqual(["free", "free", "demo"]);
  }
});
