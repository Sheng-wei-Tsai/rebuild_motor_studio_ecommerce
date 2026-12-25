import { expect, test } from "@playwright/test";
import { GUIDES } from "../../src/lib/guides";
import { visits } from "../../src/app/en/guide/entries";

test("English guides expose local answers and the correct next step without scripts", async ({
  browser,
  baseURL,
}, info) => {
  const page = await browser.newPage({
    baseURL,
    javaScriptEnabled: false,
    viewport: info.project.name === "390" ? { width: 320, height: 844 } : (info.project.use.viewport ?? undefined),
  });
  try {
    for (const guide of GUIDES) {
      const path = "/en/guide/" + guide.slug;
      expect((await page.goto(path))?.status()).toBe(200);
      const visit = visits[guide.slug];
      await expect(page.locator(".shop-band")).toHaveAttribute("lang", "en");
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("h1")).toHaveText(visit.title);
      await expect(page.locator("main")).toContainText(visit.question);
      await expect(page.locator("main")).toContainText("天母東路8巷99號");
      await expect(page.locator("#phrase a")).toHaveAttribute("href", "/en/booking?service=" + guide.serviceId);
      await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", new RegExp(path + "$"));
      await expect(page.locator(".locale-link")).toHaveAttribute("href", path.slice(3));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  } finally {
    await page.close();
  }
});
