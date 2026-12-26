import { expect, test } from "@playwright/test";

test("an applicant can switch languages both ways and call the shop", async ({ page }) => {
  await page.goto("/about");
  await page.getByRole("link", { name: /了解工作與應徵方式/ }).click();
  await expect(page).toHaveURL(/\/careers$/);
  await page.locator(".locale-link").click();
  await expect(page).toHaveURL(/\/en\/careers$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("h1")).toContainText("motorcycle technicians");
  await expect(page.locator(".job-sheet a[href^='tel:']")).toHaveAttribute("href", "tel:+886228735552");
  await page.locator(".locale-link").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hant");
  await expect(page.locator("h1")).toContainText("機車技師");
});

test("a rider can use a local Chinese note and navigate in English", async ({ page }) => {
  await page.goto("/en");
  const visit = page.getByRole("banner").getByRole("link", { name: "Plan a visit", exact: true });
  await expect(visit).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.locator(".locale-link").focus();
  await page.keyboard.press("Tab");
  await expect(visit).toBeFocused();
  await expect(visit).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(visit).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(/\/en\/booking$/);
  await page.getByLabel("What do you need?").selectOption({ label: "Emission Test" });
  await page.getByLabel("Scooter model").fill("Cygnus");
  await expect(page.locator(".mechanic-note")).toContainText("驗排氣");
  await expect(page.locator(".mechanic-note")).toContainText("Cygnus");
  await expect(page).not.toHaveURL(/Cygnus/);
  await page.locator(".locale-link").click();
  await expect(page).toHaveURL(/\/booking$/);
});

test("English menu, opening hours and calendar", async ({ page, request }) => {
  await page.goto("/en/services");
  if (await page.locator(".nav-toggle").isVisible()) await page.locator(".nav-toggle").click();
  await page.locator(".nav-main").getByText("Visit us").click();
  await expect(page.locator("main")).toContainText("Sunday");
  await expect(page.locator("main")).toContainText("Closed");
  const date = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  const response = await request.get("/api/care/calendar?lang=en&item=maintenance&date=" + date);
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("SUMMARY:Scooter maintenance");
});

test("buyer and seller can keep their place across languages without leaking private fields", async ({ page }) => {
  await page.goto("/en/trade?intent=sell&note=private");
  const toggle = page.locator(".locale-link");
  await expect(toggle).toHaveAttribute("href", "/trade?intent=sell");
  await page.getByRole("checkbox").first().check();
  await toggle.click();
  await expect(page.locator("h1")).toContainText("在台灣買賣機車");
  await expect(page.locator(".rider-note")).toContainText("我想賣機車");
  await expect(page.getByRole("checkbox").first()).toBeChecked();
  await toggle.click();
  await expect(page).toHaveURL(/\/en\/trade\?intent=sell$/);
  await page.getByRole("link", { name: "Buy new", exact: true }).click();
  await expect(page.locator(".rider-note")).toContainText("我想買新機車");
  await expect(page.getByRole("checkbox").first()).not.toBeChecked();
  await page.getByRole("link", { name: "Buy used", exact: true }).click();
  await expect(page.locator(".rider-steps")).toContainText("30 days");
  await expect(page.locator(".rider-steps")).toContainText("Five years");
  await expect(page.locator(".rider-note")).toContainText("想買二手機車");
  await page.getByRole("link", { name: /Used scooters & availability/ }).click();
  await expect(page).toHaveURL(/\/en\/used-bikes$/);
  await expect(page.locator("main")).toContainText("Call");
});

test("model filters, guide pages and booking service have a matching destination", async ({ page }) => {
  const toggle = page.locator(".locale-link");
  await page.goto("/new?brand=SYM&type=adv&token=secret");
  await toggle.click();
  await expect(page).toHaveURL(/\/en\/new\?brand=SYM&type=adv$/);
  await expect(page.locator(".new-bikes")).toContainText("KRNBT");
  await expect(page.locator(".new-bikes section")).toHaveCount(1);
  await toggle.click();
  await expect(page).toHaveURL(/\/new\?brand=SYM&type=adv$/);
  await page.goto("/guide/vespa-classic-repair-taipei");
  await toggle.click();
  await expect(page.locator("h1")).toContainText("Classic Vespa");
  await toggle.click();
  await expect(page).toHaveURL(/\/guide\/vespa-classic-repair-taipei$/);
  await page.goto("/booking?service=used-bike-trade&bike=private");
  await toggle.click();
  await expect(page).toHaveURL(/\/en\/booking\?service=used-bike-trade$/);
  await expect(page.locator(".mechanic-note")).toContainText("二手");
});

test("checklists and shop notes still work with restricted browser permissions", async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("hfd-trade-")) throw new DOMException("Full", "QuotaExceededError");
      write.call(this, key, value);
    };
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto("/en/trade?intent=sell");
  const first = page.getByRole("checkbox").first();
  await first.check();
  await expect(page.locator(".rider-steps progress")).toHaveAttribute("value", "1");
  await page.getByRole("button", { name: "Reset checklist" }).click();
  await expect(first).not.toBeChecked();
  await page.locator(".rider-jump").click();
  await expect(page.locator("#shop-note")).toBeInViewport();
  await page.getByRole("button", { name: "Copy Chinese message" }).click();
  await expect(page.locator("#shop-note")).toContainText("show this screen");
});

test("the English workshop keeps navigation and directions usable without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        return type.startsWith("webgl") ? null : Reflect.apply(getContext, this, [type, ...args]);
      },
    });
  });
  await page.goto("/en");
  const shop = page.locator(".en-workshop");
  await expect(shop.getByRole("status")).toHaveText("Workshop preview");
  for (const selector of [".mini-embed", ".mini-status"]) {
    await expect(shop.locator(selector)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(shop.locator(selector)).toHaveCSS("background-image", "none");
  }
  await expect(shop.locator("canvas")).toHaveCSS("background-image", /island-embed\.webp/);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator(".nav-book")).toBeVisible();
  await expect(page.locator("body")).not.toHaveCSS("overflow-y", "hidden");
  await page.getByRole("link", { name: "Find the shop" }).click();
  await expect(page).toHaveURL(/\/en\/contact$/);
  await expect(page.locator("main")).toContainText("Lane 8, Tianmu E. Rd.");
  await page.goBack();
  await page.getByRole("link", { name: /Explain a problem/ }).click();
  await expect(page).toHaveURL(/\/en\/check$/);
  await expect(page.locator(".miniature")).toHaveCount(0);
});

test("the English hero fills the first screen and leaves shopping links below it", async ({ page, isMobile }) => {
  const sizes = isMobile
    ? [[390, 844], [320, 568], [844, 390]]
    : [[779, 939], [1366, 720], [1440, 900], [1024, 768], [1366, 600], [2560, 1300]];
  await page.goto("/en");
  // Resize the mounted canvas, including a portrait-to-landscape change.
  await expect(page.locator(".mini-embed canvas")).toBeVisible();
  const hero = page.locator(".en-welcome");
  const paths = page.locator(".en-paths");
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    const layout = () =>
      page.evaluate(() => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        return {
          below: rect(".en-paths").top - innerHeight,
          gap: rect(".en-paths").top - rect(".en-welcome").bottom,
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          clear: rect(".mini-embed").top >= rect(".en-intro").bottom || rect(".mini-embed").left >= rect(".en-intro").right,
          canvas: rect(".mini-embed :is(canvas, .mini-poster)").height / innerHeight,
        };
      });
    // The masthead's ResizeObserver may run after the viewport change.
    await expect.poll(async () => {
      const { below } = await layout();
      return below >= 0 && (height < 700 || below < 2);
    }, { message: `${width}x${height}` }).toBe(true);
    const now = await layout();
    expect(now.below).toBeGreaterThanOrEqual(0);
    expect(now.gap).toBe(0);
    expect(now.sideways).toBe(0);
    expect(now.clear).toBe(true);
    expect(now.canvas).toBeGreaterThan(0.48);
    // On a normal screen the links follow directly after the fold, without a tall blank gap.
    if (height >= 700) expect(now.below).toBeLessThan(2);
  }
  // The masthead already has the phone number, and the address stays further down.
  await expect(hero).not.toContainText("2873");
  await expect(hero).not.toContainText("Lane 8");
  await paths.scrollIntoViewIfNeeded();
  await expect(paths.getByRole("link", { name: /Check inventory/ })).toBeInViewport();
});

test("English shopping links lead to used stock, the seller checklist and new models", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en");
  const shopping = page.getByRole("navigation", { name: "Scooter shopping" });
  const links = shopping.getByRole("link");
  await expect(links).toHaveCount(3);
  await expect(links.nth(0)).toHaveAttribute("href", "/en/used-bikes");
  await expect(links.nth(1)).toHaveAttribute("href", "/en/trade?intent=sell");
  await expect(links.nth(2)).toHaveAttribute("href", "/en/new");

  await links.first().focus();
  await page.keyboard.press("Tab");
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/trade\?intent=sell$/);
  await expect(page.locator(".rider-note")).toContainText("我想賣機車");
});

test("workshop controls reset by keyboard and maintenance opens the visit sheet", async ({ page }) => {
  await page.goto("/en");
  const views = page.getByRole("group", { name: "Workshop views" });
  await views.getByRole("button", { name: "Mini", exact: true }).click();
  await expect(page.getByText("Austin Mini", { exact: true })).toBeVisible();
  await page.locator(".mini-embed canvas").press("Home");
  await expect(views.getByRole("button", { name: "360°" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".mini-detail")).toHaveCount(0);
  const play = views.getByRole("button", { name: /animation/ });
  const before = await play.getAttribute("aria-label");
  await play.click();
  await expect(play).not.toHaveAttribute("aria-label", before!);
  await page.getByRole("link", { name: "Plan a maintenance visit" }).click();
  await expect(page).toHaveURL(/\/en\/booking\?service=maintenance$/);
  await expect(page.locator(".mechanic-note")).toContainText("保養");
});

test("Chinese booking uses the English calendar style and opens the Chinese page", async ({ page }) => {
  const visit = page.locator(".site-nav .nav-book");
  const style = () => visit.evaluate((link) => {
    const { backgroundColor, color, boxShadow, fontSize, gap, minHeight } = getComputedStyle(link);
    return { backgroundColor, color, boxShadow, fontSize, gap, minHeight };
  });
  await page.goto("/en");
  const english = await style();
  await page.goto("/");
  await expect(visit).toHaveText("預約進廠");
  await expect(visit.locator('svg[aria-hidden="true"]')).toBeVisible();
  expect(await style()).toEqual(english);
  await page.locator(".locale-link").focus();
  await page.keyboard.press("Tab");
  await expect(visit).toBeFocused();
  await expect(visit).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/booking$/);
  await expect(visit).toHaveAttribute("aria-current", "page");
  await expect(visit).toHaveCSS("text-decoration-line", "underline");
});
