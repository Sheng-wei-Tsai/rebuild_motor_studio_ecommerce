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

test("booking form submits a validated request", async ({ page }) => {
  await page.goto("/booking");

  await page.getByLabel("服務項目").selectOption("maintenance");
  await page.getByLabel("品牌").selectOption("sym");
  await page.getByLabel("車型年份").fill("野狼 125");
  await page.getByLabel("日期").selectOption({ index: 1 });
  await page.getByLabel("時段").selectOption("10:00");
  await page.getByLabel("姓名").fill("Tsai");
  await page.getByLabel("電話").fill("0912345678");
  await page.getByLabel("LINE ID").fill("@example");
  await page.getByRole("button", { name: /確認預約/ }).click();

  await expect(page.getByRole("status")).toContainText(/預約已送出/);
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
