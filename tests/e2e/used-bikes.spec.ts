import { expect, test } from "@playwright/test";

test("empty stock leads to the shop, real cases and a Vespa inquiry", async ({ page }) => {
  await page.goto("/used-bikes");
  const main = page.getByRole("main");
  await expect(main.getByText("目前庫存請洽門市")).toBeVisible();
  await expect(main.getByRole("link", { name: /致電/ })).toHaveAttribute("href", /^tel:/);
  await expect(main.getByText(/NT\$|LOT #|prototype/i)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await main.getByRole("link", { name: /偉士牌 GTS300 大保養/ }).click();
  await expect(page.getByRole("dialog", { name: /GTS300/ })).toBeVisible();

  await page.goto("/used-bikes");
  await main.getByRole("link", { name: "詢問老偉士整修" }).click();
  await expect(page.getByLabel("服務項目")).toHaveValue("vespa-specialist");
});

test("retired prototype listings are gone", async ({ request }) => {
  expect((await request.get("/used-bikes/vespa-px150e-1978")).status()).toBe(404);
});
