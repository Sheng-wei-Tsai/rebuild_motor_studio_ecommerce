import { expect, test } from "@playwright/test";

test("local questions, shop identity and useful actions work without JavaScript", async ({
  browser,
  baseURL,
  request,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto("/en/contact");
    await expect(page.locator("article[lang=en] #tianmu")).toContainText("Taipei American School");
    await expect(page.locator("#zhishan")).toContainText("Taipei European School");
    await expect(page.locator("#yangmingshan")).toContainText("Jianye Road");
    await expect(page.locator("address").first()).toContainText("天母東路8巷99號");
    const shop = JSON.parse(await page.locator('script[type="application/ld+json"]').first().innerText());
    expect(shop["@type"]).toBe("MotorcycleRepair");
    expect(shop.alternateName).toContain("HAOFADA");
    await page.locator("#zhishan a").click();
    await expect(page.locator(".mechanic-note")).toContainText("驗排氣");
    await expect(page.getByLabel("What do you need?")).toBeDisabled();
    await expect(page.getByLabel("Preferred time")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Copy Chinese text" })).toBeDisabled();
    await expect(page.locator(".job-sheet noscript p")).toContainText("Enable JavaScript", { useInnerText: true });
    await page.goto("/contact");
    await expect(page.locator("#tianmu")).toContainText("台北美國學校");
    await expect(page.locator("#zhishan")).toContainText("芝山");
    const text = await (await request.get("/llms.txt")).text();
    for (const part of ["/en/check", "/en/contact", "/en/trade?intent=sell", shop.telephone])
      expect(text).toContain(part);
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toMatch(/hreflang="en" href="[^"]+\/en\/contact"/);
    expect(xml).not.toMatch(/\/admin|\/api\/|\/post\//);
  } finally {
    await page.close();
  }
});

test("a visitor can take a specific Chinese repair note to the counter", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("link", { name: "Explain a problem →" }).click();
  await expect(page.locator(".mechanic-note")).toContainText("請先報價再施工");
  await expect(page.locator(".mechanic-note")).not.toContainText("車況，想請師傅");
  await page.goto("/en");
  await page.getByRole("link", { name: /Commuting from Yangmingshan/ }).click();
  await expect(page.locator("#yangmingshan")).toBeInViewport();
  await page.locator("#yangmingshan a").click();
  await expect(page.locator(".mechanic-note")).toContainText("煞車手感");
  await page.getByLabel("Scooter model").fill("private text");
  await expect(page.locator(".locale-link")).toHaveAttribute("href", "/check");
  await page.goto("/en/used-bikes");
  await page.getByRole("link", { name: /Ask about stock/ }).click();
  await expect(page.locator("#shop-note")).toBeInViewport();
  await expect(page.locator("#shop-note")).toContainText("想買二手機車");
});
