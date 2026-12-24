import { expect, test, type Page } from "@playwright/test";

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const spray = (page: Page) => page.locator(".spray");
const left = async (page: Page) => Number(await spray(page).getAttribute("data-left"));

async function openBay(page: Page) {
  await page.goto("/");
  await spray(page).scrollIntoViewIfNeeded();
  await expect(spray(page)).toHaveAttribute("data-mode", "dirty");
  // on to where the can has landed and the part can be sprayed
  await expect.poll(() => page.evaluate(() => {
    const ready = getComputedStyle(document.querySelector(".spray-target")!).pointerEvents === "auto";
    if (!ready) scrollBy({ top: 120, behavior: "instant" });
    return ready;
  }), { intervals: [80] }).toBe(true);
}

test("the carburettor can be sprayed clean from the keyboard", async ({ page }) => {
  await openBay(page);
  const target = page.getByRole("button", { name: /用化油器清潔劑噴洗浮筒室/ });
  await target.focus();
  const before = await left(page);
  await page.keyboard.down("Space");
  await expect.poll(() => left(page)).toBeLessThan(before - 0.08); // a hit in the middle, not on the rim
  await page.keyboard.up("Space");
});

test("the Tab key goes from the drawers to the carburettor, and what is focused is on screen", async ({ page }) => {
  await page.goto("/");
  await page.locator('details[data-drawer="two-stroke-overhaul"] summary').focus();
  await page.keyboard.press("Tab");
  await expect(page.locator('details[data-drawer="errands"] summary')).toBeFocused();
  await expect(page.locator('details[data-drawer="errands"] summary')).toBeInViewport();
  await expect(spray(page)).toHaveAttribute("data-mode", /pair|dirty/);
  await spray(page).scrollIntoViewIfNeeded();
  await expect(spray(page)).toHaveAttribute("data-mode", "dirty");
  await page.keyboard.press("Tab");
  await expect(page.locator(".spray-target")).toBeFocused();
  await expect(page.locator(".spray-target")).toBeInViewport({ ratio: 0.5 });
});

test("one press cleans the whole carburettor, and another makes it dirty again", async ({ page }) => {
  await openBay(page);
  const action = page.locator(".spray-actions").getByRole("button");
  await action.click();
  await expect(spray(page)).toHaveAttribute("data-mode", "clean");
  await action.click();
  await expect(spray(page)).toHaveAttribute("data-mode", "dirty");
});

test("holding the mouse sprays, passing over does not", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "mouse only");
  await openBay(page);
  const box = (await page.locator(".spray-target").boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x - 40, y);
  await page.mouse.move(x, y, { steps: 6 });
  expect(await left(page)).toBe(1);
  await page.mouse.down();
  await page.mouse.move(x - 60, y + 30, { steps: 12 });
  await expect.poll(() => left(page)).toBeLessThan(0.98);
  await page.mouse.up();
});

test("a finger swiping over the carburettor scrolls the page", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "touch only");
  await openBay(page);
  const box = (await page.locator(".spray-target").boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const top = await page.evaluate(() => scrollY);
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
  await send("touchStart", y);
  for (let i = 1; i <= 14; i++) await send("touchMove", y - i * 14);
  await send("touchEnd");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top + 60);
  expect(await left(page)).toBe(1);
});

test("with reduced motion the before and after photos stand side by side", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await spray(page).scrollIntoViewIfNeeded();
  await expect(spray(page)).toHaveAttribute("data-mode", "pair");
  await expect(page.locator(".spray-before")).toBeVisible();
  await expect(page.locator(".spray-after")).toBeVisible();
  await expect(page.locator(".spray-actions")).toBeHidden();
});

test("the stockroom opens one bin at a time and gives the maker's number and source", async ({ page }) => {
  await page.goto("/");
  const bins = page.getByRole("group", { name: "拉開一格，看裡面的零件" }).getByRole("radio");
  expect(await bins.count()).toBe(16);
  const counter = page.locator(".counter");
  for (const i of [0, 7, 15]) {
    // Pressed on its picture: the radio itself is only for the keyboard and screen readers.
    await page.locator(".bin").nth(i).click();
    await expect(bins.nth(i)).toBeChecked();
    const label = (await bins.nth(i).getAttribute("aria-label"))!;
    const number = (await counter.locator(".counter-number").textContent())!;
    expect(label).toContain(number);
    await expect(counter.getByRole("link").first()).toHaveAttribute("href", /^https:\/\//);
  }
  await bins.nth(15).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(bins.nth(14)).toBeChecked();
  await expect(page.locator(".stockroom")).not.toContainText(/NCY|Webike|副廠|100%/);
});

test("a chosen tyre turns to its label, and the label is read out beside it", async ({ page }) => {
  await page.goto("/services");
  const rack = page.locator(".tyres");
  const picks = rack.locator(".tyre-pick").getByRole("radio");
  await expect(picks).toHaveCount(9);
  await expect(rack.getByAltText("M6237 胎面上的紙標籤")).toBeVisible();
  await rack.locator(".tyre").nth(4).click();
  await expect(picks.nth(4)).toBeChecked();
  await expect(rack.locator(".tyre-read h4")).toHaveText("RACING BATTLAX V02");
  await expect(rack.locator(".tyre-read")).toContainText("外徑 655 公釐");
  await expect(rack.getByAltText("RACING BATTLAX V02 胎面上的紙標籤")).toBeVisible();
  const dial = rack.getByRole("slider", { name: "轉動輪胎" });
  await dial.press("Home");
  await expect(dial).toHaveAttribute("aria-valuetext", "看胎側");
  await expect(rack.locator(".tyre-turn")).toBeVisible();
  await dial.press("End");
  await expect(rack.locator(".tyre-turn")).toHaveCount(0);
  await picks.nth(4).focus();
  await page.keyboard.press("ArrowRight");
  await expect(picks.nth(5)).toBeChecked();
  await expect(rack.locator(".tyre-read")).toContainText("不能騎上一般道路");
  expect(await rack.locator(".tyre-lines small a").count()).toBeGreaterThanOrEqual(6);
  await expect(rack).toContainText("尺寸與現貨請洽門市");
  await expect(rack).not.toContainText(/NT\$|\d+ ?元/);
});

test("with reduced motion the label is simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/services");
  await page.locator(".tyre").nth(2).click();
  await expect(page.getByAltText("Power Shift 胎面上的紙標籤")).toBeVisible();
  await expect(page.locator(".tyre-turn")).toHaveCount(0);
});

test("the factory tyre of a bike comes from its manual, and names a maker only where the manual does", async ({ page }) => {
  await page.goto("/services");
  const factory = page.locator(".factory");
  await expect(factory.locator(".factory-answer")).toContainText("正新 CHENG SHIN C922Y");
  await factory.locator(".factory-model select").selectOption({ label: "CYGNUS XR（GQR155）" });
  await expect(factory.locator(".factory-answer")).toContainText("110/70-12 47L");
  await expect(factory.getByAltText(/MA-R1N/)).toBeVisible();
  await factory.getByRole("radio", { name: "光陽" }).check();
  await expect(factory.locator(".factory-answer")).toContainText("沒有寫輪胎廠牌，請洽門市");
  await expect(factory.locator(".factory-label")).toHaveCount(0);
  await expect(factory.locator(".factory-answer a")).toHaveAttribute("href", /^https:\/\/www\.kymco\.com\.tw\/.+#page=\d+$/);
});

test("journal filters narrow the list and can be undone", async ({ page }) => {
  await page.goto("/journal");
  // The filters appear from the fourth post on. The shop starts with fewer; the posting tests before this one add some.
  test.skip((await page.locator(".journal-filters").count()) === 0, "too few posts for the filters");
  const all = await page.locator(".journal-card").count();
  const pick = page.locator(".journal-filters .journal-row").first().getByRole("link").nth(1);
  const [name, count] = await pick.evaluate((a) => [a.firstChild!.textContent!, Number(a.querySelector("small")!.textContent)] as const);
  await pick.click();
  await expect(page).toHaveURL(/[?&](bike|tag)=/); // the first row is the makes, or the jobs if there is only one make
  await expect(page.locator(".journal-found")).toHaveText(`${name}：${count} 篇`);
  await expect(page.locator(".journal-card")).toHaveCount(count);
  await page.locator(".journal-filters .journal-row").first().getByRole("link").first().click();
  await expect(page.locator(".journal-card")).toHaveCount(all);
});

test("no sideways scroll at any common width", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "sets its own widths");
  for (const path of ["/", "/services", "/journal"]) {
    await page.goto(path);
    for (const width of [360, 390, 768, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
