import { expect, test, type Page } from "@playwright/test";
import { contentDecisions, shopInfo } from "../../src/lib/data";

test("home page exposes primary navigation and CTAs", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: `${shopInfo.nameCn} 天母機車維修保養・排氣定檢站` })).toBeVisible();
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

const sign = (page: Page) => page.getByRole("main").getByRole("button", { name: "好發達霓虹燈招牌" });
const light = (page: Page) => page.locator(".neon-name").evaluate((el) => Number(getComputedStyle(el).opacity));

test("the neon sign comes on by itself, and its chain switches it off and on", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => light(page)).toBe(1);
  await expect(sign(page)).toHaveAttribute("aria-pressed", "true");
  await sign(page).press("Enter");
  await expect(sign(page)).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => light(page)).toBe(0);
  // off means off: nothing in the sign moves any more
  expect(await page.locator(".neon").evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length)).toBe(0);
  await sign(page).click();
  await expect.poll(() => light(page)).toBe(1);
});

test("the sign rests while nobody can see it", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => light(page)).toBe(1);
  const buzz = () => page.locator(".neon-road").evaluate((el) => el.getAnimations().find((a) => (a as CSSAnimation).animationName === "neon-buzz")?.playState);
  await expect.poll(buzz).toBe("running");
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await expect.poll(buzz).toBe("paused");
});

test("the tear-off calendar shows the day it is in Taipei", async ({ page }) => {
  // half past five in the afternoon in London is already tomorrow in Taipei
  await page.clock.setFixedTime(new Date("2027-02-28T17:30:00Z"));
  await page.goto("/");
  const booking = page.getByRole("main").getByRole("link", { name: "預約進廠" });
  await expect(booking).toContainText(/3\s*月\s*1\s*星期一/);
  for (const link of [booking, page.getByRole("main").getByRole("link", { name: "打電話" })]) {
    const box = (await link.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the sign burns, and the calendar does not guess a date", async ({ page }) => {
    await page.goto("/");
    expect(await light(page)).toBe(1);
    const booking = page.getByRole("main").getByRole("link", { name: "預約進廠" });
    await expect(booking).toBeVisible();
    await expect(booking).not.toContainText(/\d/);
  });
});

/** Where the enlarged row stands: the scale of the picture, and the middle can in the window. */
const zoom = (page: Page) => page.evaluate(() => {
  const cam = document.querySelector(".walk-pin > .walk-cam")!;
  const shot = document.querySelector(".walk-shot")!;
  return { scale: new DOMMatrixReadOnly(getComputedStyle(cam).transform).a, sharp: Number(getComputedStyle(shot).opacity) };
});
const scrollToEndOfWalk = (page: Page) => page.evaluate(() => {
  const walk = document.querySelector(".walk-from")!.getBoundingClientRect();
  scrollTo({ top: scrollY + walk.bottom - innerHeight - 40, behavior: "instant" });
});

test("scrolling walks up to the cans on the bench, and the keyboard brings the bench back", async ({ page }) => {
  await page.goto("/");
  expect((await zoom(page)).scale).toBeCloseTo(1, 2);
  await scrollToEndOfWalk(page);
  await expect.poll(async () => (await zoom(page)).scale).toBeGreaterThan(2.4);
  expect((await zoom(page)).sharp).toBeCloseTo(1, 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // the next section waits behind with the same picture in the same place
  const top = (of: string) => page.locator(of).first().evaluate((el) => el.getBoundingClientRect().top);
  await page.evaluate(() => scrollBy({ top: document.querySelector(".walk-from")!.getBoundingClientRect().bottom - innerHeight, behavior: "instant" }));
  await expect.poll(async () => Math.abs((await top(".walk-shot img")) - (await top(".walk-next .bench-row img")))).toBeLessThan(1);
  // someone tabbing back through the page has to see what is focused
  await page.locator('details[data-drawer="errands"] summary').focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator('details[data-drawer="two-stroke-overhaul"] summary')).toBeInViewport();
  await expect.poll(async () => (await zoom(page)).scale).toBeCloseTo(1, 2);
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("the bench stays as it is while the page scrolls past", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => scrollTo({ top: 400, behavior: "instant" }));
    await expect(page.locator(".walk-shot")).toBeHidden();
    expect((await zoom(page)).scale).toBe(1);
  });
  test("the neon sign is simply on", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => light(page)).toBe(1);
    expect(await page.locator(".neon").evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  });
});

test("the wrench clicks at the set torque, and a socket that is too big rounds the bolt", async ({ page }) => {
  await page.goto("/");
  const wrench = page.locator(".bench-wrench");
  await wrench.scrollIntoViewIfNeeded();
  const handle = wrench.getByRole("slider", { name: "拉扳手" });
  await handle.focus();
  await handle.fill("30");
  await expect(wrench).toContainText("還沒鎖緊");
  await handle.fill("59");
  await handle.press("ArrowRight");
  await expect(handle).toHaveAttribute("aria-valuetext", "扭力到了，停手");
  await handle.fill("95");
  await expect(wrench).toContainText("鎖過頭了");

  await wrench.getByRole("radio", { name: "大了一號" }).check({ force: true });
  await handle.fill("20");
  await expect(wrench).toContainText("空轉");
  await handle.fill("50");
  await expect(wrench).toContainText("只有六個角受力");
  await handle.fill("80");
  await handle.fill("50");
  await expect(wrench).toContainText("角磨圓了"); // the damage stays
  await wrench.getByRole("radio", { name: "剛好" }).check({ force: true });
  await expect(wrench).toContainText("還沒鎖緊");
});

test("the handle of the wrench can be pulled with a mouse", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "mouse only");
  await page.goto("/");
  const wrench = page.locator(".bench-wrench");
  const handle = wrench.getByRole("slider", { name: "拉扳手" });
  await handle.fill("0");
  await wrench.locator(".wrench-grip").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  // wait for the page to stop moving: pictures above may still be arriving
  let last = "";
  await expect.poll(async () => {
    const now = JSON.stringify(await wrench.locator(".wrench-grip").boundingBox());
    const still = now === last;
    last = now;
    return still;
  }, { intervals: [500] }).toBe(true);
  const box = (await wrench.locator(".wrench-grip").boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 240, { steps: 10 });
  await page.mouse.up();
  expect(Number(await handle.inputValue())).toBeGreaterThan(40);
});
