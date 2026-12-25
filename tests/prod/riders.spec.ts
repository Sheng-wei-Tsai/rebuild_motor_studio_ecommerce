import { expect, test } from "@playwright/test";

test("English pages accept public context on a production build", async ({ page }) => {
  for (const [path, text] of [
    ["/en/booking?service=used-bike-trade", "買賣二手車"],
    ["/en/cases?work=gsr-frame-restoration", "GSR frame restoration"],
    ["/en/trade?intent=sell", "我想賣機車"],
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("main")).toContainText(text);
    await expect(page.locator(".locale-link")).toHaveAttribute("href", path.slice(3));
  }
});
