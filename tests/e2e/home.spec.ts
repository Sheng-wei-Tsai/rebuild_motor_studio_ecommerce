import { expect, test } from "@playwright/test";

test("home page exposes primary navigation and CTAs", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /騎得順心/ })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /立即預約/ })).toBeVisible();
  await expect(main.getByRole("link", { name: "二手車與老偉士詢問" })).toHaveAttribute("href", "/used-bikes");
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  for (const path of ["/workshop", "/garage", "/line", "/orders", "/tech", "/admin"])
    await expect(page.locator(`a[href^="${path}"]`), path).toHaveCount(0);
});

test("workshop slide links directly to its case", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "下一張" }).click();
  await page.getByRole("link", { name: /看維修紀錄/ }).click();
  await expect(page.getByRole("dialog", { name: /化油器/ })).toBeVisible();
});

test("help widget answers a quick reply and links only to live pages", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "開啟常見問題" }).click();
  const dialog = page.getByRole("dialog", { name: "常見問題" });
  await expect(dialog).toBeVisible();
  expect(await dialog.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")))).toEqual([
    "tel:+886228735552",
    "/check",
    "/guide",
  ]);
  await page.getByRole("button", { name: /營業時間/ }).click();
  await expect(page.getByText(/週一/)).toBeVisible();
});
