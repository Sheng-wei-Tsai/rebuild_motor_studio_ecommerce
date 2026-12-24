import { expect, test } from "@playwright/test";
import { contentDecisions, shopInfo } from "../../src/lib/data";

test("home page exposes primary navigation and CTAs", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "天母機車維修保養 與排氣定檢站" })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "預約進廠" })).toHaveAttribute("href", "/booking");
  await expect(main.getByRole("link", { name: "打電話" })).toHaveAttribute("href", shopInfo.telHref);
  await expect(main.getByRole("link", { name: "二手車與老偉士詢問" })).toHaveAttribute("href", "/used-bikes");
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  for (const path of ["/workshop", "/garage", "/line", "/orders", "/tech", "/admin"])
    await expect(page.locator(`a[href^="${path}"]`), path).toHaveCount(0);
});

test("first screen on a phone says what, where and when, and lets you call or book", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "phone layout only");
  // A small phone with the browser bars showing.
  await page.setViewportSize({ width: 360, height: 560 });
  await page.goto("/");
  const main = page.getByRole("main");
  const hours = page.getByRole("region", { name: "營業時間與電話" });
  for (const item of [
    page.getByRole("heading", { level: 1 }),
    main.getByRole("link", { name: shopInfo.addressCn }),
    hours.getByText(/平日 09:30/),
    hours.getByRole("link", { name: shopInfo.phone }),
    main.getByRole("link", { name: "打電話" }),
    main.getByRole("link", { name: "預約進廠" }),
  ])
    await expect(item).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("about page does not publish the internal launch checklist", async ({ page }) => {
  const response = await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1, name: "關於好發達" })).toBeVisible();
  // The HTML also carries the data sent to the browser, so check that and not only the visible text.
  const html = await response!.text();
  expect(contentDecisions.length).toBeGreaterThan(0);
  for (const text of ["上線前需要你確認", "needs-confirmation", ...contentDecisions.map((d) => d.label)])
    expect(html, text).not.toContain(text);
});

test("home photos link directly to their case", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /看這台車的 \d+ 張照片/ }).click();
  const dialog = page.getByRole("dialog", { name: /化油器/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "關閉案例" }).click();
  await expect(dialog).toHaveCount(0);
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
  await dialog.getByRole("button", { name: /營業時間/ }).click();
  await expect(dialog.getByText(/週一/)).toBeVisible();
});
