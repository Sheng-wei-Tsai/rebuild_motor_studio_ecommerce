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
  await expect(page.getByRole("heading", { name: /偉士 PX150E/ })).toBeVisible();
  await expect(page.getByText(/NT\$/)).toBeVisible();
});

test("service choice carries into a local-only phone booking summary", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /日常保養/ }).click();
  await expect(page.getByLabel("服務項目")).toHaveValue("maintenance");
  await expect(page.getByRole("button", { name: /開啟 LINE/ })).toHaveCount(0);
  const posts: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" || request.url().includes("Sample125")) posts.push(request.url());
  });
  await page.getByLabel("品牌").selectOption({label: "三陽"});
  await page.getByLabel("車型年份").fill("Sample125");
  await page.getByLabel("希望日期").selectOption({ index: 1 });
  await page.getByLabel("希望時段").selectOption("10:00");
  await page.getByRole("button", { name: "整理預約需求" }).click();
  await expect(page.getByRole("status")).toContainText("Sample125");
  await expect(page.getByRole("status")).toContainText("尚未送出預約");
  await expect(page.getByRole("status").locator("a")).toHaveAttribute("href", /^tel:/);
  await expect(page.locator("input")).toHaveCount(1);
  expect(posts).toEqual([]);
});

test("workshop slide links directly to its case", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", {name:"下一張"}).click();
  await page.getByRole("link", {name:/看維修紀錄/}).click();
  await expect(page.getByRole("dialog", { name: /化油器/ })).toBeVisible();
});

test("booking validation response excludes customer details", async ({request}) => {
  const response = await request.post("/api/booking", { data: {
    serviceId:"maintenance", brandId:"sym", model:"Sample", date:"2027-01-20",
    time:"10:00", name:"Test", phone:"0900000000", lineId:"@example"
  }});
  expect(await response.json()).toEqual({ok:true});
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("LINE widget opens and responds to a quick reply", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /開啟 LINE/ }).click();
  await expect(page.getByRole("dialog", { name: /LINE 客服/ })).toBeVisible();
  await page.getByRole("button", { name: /營業時間/ }).click();
  await expect(page.getByText(/週一/)).toBeVisible();
});

test("owner can review materials and record an inventory sale", async ({ page }) => {
  await page.goto("/admin/materials");

  await expect(page.getByRole("heading", { name: /材料庫存後台/ })).toBeVisible();
  await expect(page.locator("article").filter({ hasText: "HFD-SYM-BRK-001" }).first()).toBeVisible();
  await expect(page.getByText("real image").first()).toBeVisible();
  await expect(page.getByText(/僅剩 1/).first()).toBeVisible();

  await page.getByLabel("材料").selectOption("universal-wurth-10w40");
  await page.getByLabel("數量").fill("1");
  await page.getByLabel("工單號").fill("SO-E2E-001");
  await page.getByRole("button", { name: "登記銷售" }).click({ force: true });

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
