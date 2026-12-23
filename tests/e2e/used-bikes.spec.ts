import { expect, test } from "@playwright/test";

test("used bike listing links to a detail page", async ({ page }) => {
  await page.goto("/used-bikes");

  await page.getByRole("link", { name: /偉士 PX150E/ }).click();
  await expect(page).toHaveURL(/\/used-bikes\/vespa-px150e-1978/);
  await expect(
    page.getByRole("heading", { name: /偉士 PX150E/ }),
  ).toBeVisible();
  await expect(page.getByText(/NT\$/)).toBeVisible();
});
