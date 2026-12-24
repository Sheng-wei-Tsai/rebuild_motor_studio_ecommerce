import { expect, test, type Page } from "@playwright/test";

const stage = (page: Page) => page.getByRole("group", { name: /工具櫃/ });
const drawer = (page: Page, id: string) => page.locator(`details[data-drawer="${id}"]`);
const front = (page: Page, id: string) => drawer(page, id).locator("summary");

/** The test browser only has a slow software WebGL, which the site politely declines. This makes it accept. */
const allowSoftwareWebGL = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: Record<string, unknown>) {
      return Reflect.apply(original, this, [type, options && { ...options, failIfMajorPerformanceCaveat: false }]);
    } as typeof original;
  });

const live = async (page: Page) => {
  await allowSoftwareWebGL(page);
  await page.goto("/");
  await expect(stage(page)).toHaveAttribute("data-mode", "live", { timeout: 45_000 });
};

test.describe("live scene", () => {
  test.describe.configure({ timeout: 90_000 });

  test("a mouse pulls a drawer open, and a short tug lets it slide back", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile", "a finger taps; only a mouse pulls");
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await live(page);
    const box = (await front(page, "repair").boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const pull = async (by: number, steps = 8) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + by, { steps });
      await page.mouse.up();
    };
    await pull(24);
    await expect(drawer(page, "repair")).not.toHaveAttribute("open");
    await pull(240, 2); // quick: the mouse has left the front before it reports a move
    await expect(drawer(page, "repair")).toHaveAttribute("open");
    await expect(drawer(page, "repair").getByRole("link", { name: "預約修車" })).toHaveAttribute("href", "/booking?service=repair");
    expect(errors).toEqual([]);
  });

  test("a tap opens one drawer at a time, and a chosen tool is marked", async ({ page }) => {
    await live(page);
    await front(page, "maintenance").click();
    await expect(drawer(page, "maintenance")).toHaveAttribute("open");
    const tool = drawer(page, "maintenance").getByRole("button", { name: /棘輪扳手/ });
    await tool.focus();
    await tool.press("Enter");
    await expect(drawer(page, "maintenance").locator('[data-tool][aria-pressed="true"]')).toHaveCount(1);
    await drawer(page, "maintenance").getByRole("button", { name: /打開下一格/ }).click();
    await expect(page.locator("details[data-drawer][open]")).toHaveCount(1);
    await expect(drawer(page, "maintenance")).not.toHaveAttribute("open");
  });

  test("the canvas never keeps a finger from scrolling the page", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "touch only");
    await live(page);
    for (const target of [stage(page).locator("canvas"), front(page, "maintenance")]) {
      const action = await target.evaluate((el) => getComputedStyle(el).touchAction);
      expect(["auto", "manipulation", "pan-y"]).toContain(action);
    }
  });
});

test("the drawers work from the keyboard", async ({ page }) => {
  await page.goto("/");
  await expect(stage(page)).toHaveAttribute("data-mode", "still");
  // a closed drawer says what it is, not how long it takes
  for (const text of await page.locator("details[data-drawer] summary").allInnerTexts()) expect(text).not.toMatch(/\d|分鐘|依/);
  await front(page, "emission-test").focus();
  await page.keyboard.press("Enter");
  await expect(drawer(page, "emission-test")).toHaveAttribute("open");
  await expect(drawer(page, "emission-test").getByRole("heading", { name: "驗排氣" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(drawer(page, "emission-test").getByRole("link", { name: "預約驗排氣" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer(page, "emission-test")).not.toHaveAttribute("open");
  await expect(front(page, "emission-test")).toBeFocused();
});

test("without WebGL every drawer still opens on its own picture", async ({ page }) => {
  const scripts: string[] = [];
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = function () {
      return null;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  page.on("request", (r) => r.url().includes(".glb") && scripts.push(r.url()));
  await page.goto("/");
  for (const id of ["vespa-specialist", "errands"]) {
    await front(page, id).click();
    const picture = drawer(page, id).locator(".chest-still img");
    await expect(picture).toBeVisible();
    await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(300);
    await expect(drawer(page, id).getByRole("link").first()).toBeVisible();
    await front(page, id).click();
  }
  expect(scripts).toEqual([]);
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("loads no scene, and shows the carburettor before and after side by side", async ({ page }) => {
    const models: string[] = [];
    page.on("request", (r) => r.url().includes(".glb") && models.push(r.url()));
    await allowSoftwareWebGL(page);
    await page.goto("/");
    await front(page, "two-stroke-overhaul").click();
    await expect(drawer(page, "two-stroke-overhaul").getByRole("link", { name: "預約二行程整修" })).toBeVisible();
    const pair = page.locator('[data-mode="pair"]');
    await pair.scrollIntoViewIfNeeded();
    await expect(pair).toBeVisible();
    await page.waitForTimeout(1_800);
    await expect(stage(page)).toHaveAttribute("data-mode", "still");
    expect(models).toEqual([]);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("a drawer opens and leads to booking", async ({ page }) => {
    await page.goto("/");
    await front(page, "maintenance").click();
    await expect(drawer(page, "maintenance").getByRole("link", { name: "預約保養、換機油" })).toBeVisible();
  });
});

test("the GTS300 job is followed one click at a time", async ({ page }) => {
  await page.goto("/cases");
  const step = page.getByRole("slider", { name: "施工步驟" });
  const before = await step.getAttribute("aria-valuetext");
  await page.getByRole("button", { name: "下一步" }).click();
  await expect(step).not.toHaveAttribute("aria-valuetext", before!);
  await step.focus();
  await page.keyboard.press("End");
  await expect(step).toHaveValue("16");
  await expect(page.getByRole("button", { name: "下一步" })).toBeDisabled();
});
