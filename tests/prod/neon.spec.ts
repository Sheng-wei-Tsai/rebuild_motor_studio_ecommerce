import { expect, test } from "@playwright/test";

test("neon artwork uses hashed AVIF URLs and keeps the responsive WebP fallback", async ({ page }) => {
  await page.goto("/");
  const glow = page.locator(".chest-glow img");
  const layout = page.viewportSize()!.width >= 900 ? "wide" : "tall";
  const sources = page.locator('picture source[type="image/avif"]');
  await expect(sources).toHaveCount(13);
  for (const url of await sources.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("srcset")))) {
    expect(url).toMatch(/^\/_next\/static\/media\/[\w-]+\.[\w-]+\.avif$/);
  }
  for (const format of ["avif", "webp"]) {
    if (format === "webp") await sources.evaluateAll((nodes) => nodes.forEach((node) => node.remove()));
    const expected = new RegExp(`/glow-${layout}\\.[\\w-]+\\.${format}$`);
    await expect.poll(() => glow.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(expected);
    await glow.evaluate((img: HTMLImageElement) => img.decode());
  }
});
