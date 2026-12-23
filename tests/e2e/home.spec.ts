import { expect, test } from "@playwright/test";

test("home page exposes primary navigation and CTAs", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /騎得順心/ })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /立即預約/ })).toBeVisible();
  await expect(main.getByRole("link", { name: /瀏覽二手車/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
});

test("workshop slide links directly to its case", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "下一張" }).click();
  await page.getByRole("link", { name: /看維修紀錄/ }).click();
  await expect(page.getByRole("dialog", { name: /化油器/ })).toBeVisible();
});

test("LINE widget opens and responds to a quick reply", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /開啟 LINE/ }).click();
  await expect(page.getByRole("dialog", { name: /LINE 客服/ })).toBeVisible();
  await page.getByRole("button", { name: /營業時間/ }).click();
  await expect(page.getByText(/週一/)).toBeVisible();
});
