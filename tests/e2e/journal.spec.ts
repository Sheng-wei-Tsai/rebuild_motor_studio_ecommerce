import { expect, request as playwrightRequest, test } from "@playwright/test";
import { pngWithMetadata } from "../fixtures/images";

test("public journal lists posts and a post exposes BlogPosting JSON-LD + booking CTA", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  if (!mobile) await page.setViewportSize({ width: 1440, height: 1000 });

  await page.goto("/journal");
  await expect(page.getByRole("heading", { level: 1, name: "今天，在天母修了什麼" })).toBeVisible();
  const cards = page.locator(".journal-card");
  expect(await cards.count()).toBeGreaterThanOrEqual(3);
  const day = cards.first().locator("time");
  await expect(day).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
  // Drawn large as month/day; the full date is there as text for screen readers.
  await expect(day.locator("> :not([aria-hidden=true])")).toHaveText((await day.getAttribute("datetime"))!);
  await expect(page.getByRole("main").getByRole("link", { name: "預約進廠", exact: true })).toBeVisible();

  if (mobile) {
    await page.getByRole("button", { name: "選單" }).click();
  }
  await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "維修日誌" })).toBeVisible();
  if (mobile) await page.keyboard.press("Escape");

  // No horizontal overflow on either layout.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: `test-results/journal-${mobile ? 390 : 1440}.png`, fullPage: true });

  const href = await page.locator(".journal-card").filter({ hasText: "偉士牌" }).first().getAttribute("href");
  expect(href).toMatch(/^\/journal\/[a-z0-9-]+$/);
  await page.goto(href!);
  await expect(page).toHaveTitle(/｜天母好發達車業維修日誌$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("偉士牌");
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join("")).not.toContain("aggregateRating");
  const posting = ld.map((t) => JSON.parse(t)).find((j) => j["@type"] === "BlogPosting");
  expect(posting).toBeTruthy();
  expect(posting.publisher["@type"]).toBe("MotorcycleRepair");
  expect(posting.publisher.areaServed).toEqual(expect.arrayContaining(["天母", "士林", "台北"]));
  expect(posting.image.length).toBeGreaterThan(0);
  await expect(page.locator(".journal-figure img").first()).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "預約進廠", exact: true })).toHaveAttribute("href", "/booking");
  await expect(page.getByRole("link", { name: "回維修日誌" })).toBeVisible();

  const missing = await page.goto("/journal/this-post-does-not-exist");
  expect(missing?.status()).toBe(404);
});

test("owner console: demo login, upload, privacy check, publish to /journal", async ({ page, baseURL }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  const note = mobile ? "MMBCU 傳動清潔，皮帶更換" : "JET SL 換機油，火星塞檢查";
  const model = mobile ? "MMBCU" : "JET SL";

  // Anonymous API access is refused.
  const anon = await playwrightRequest.newContext({ baseURL });
  expect((await anon.get("/api/admin/journal")).status()).toBe(401);
  expect((await anon.post("/api/admin/journal", { data: { action: "publish", id: "jd_seed_valve" } })).status()).toBe(401);

  await page.goto("/admin");
  await page.getByRole("link", { name: "維修日誌後台 →" }).click();
  await expect(page).toHaveURL(/\/admin\/journal$/);
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(page.getByRole("heading", { name: "維修日誌後台" })).toBeVisible();

  await page.locator('input[name="photos"]').setInputFiles({
    name: "IMG_0420.png",
    mimeType: "image/png",
    buffer: pngWithMetadata(96, 64, mobile ? [16, 17, 19] : [223, 22, 28]),
  });
  await page.locator('textarea[name="note"]').fill(note);
  await page.getByRole("button", { name: "上傳並產生草稿" }).click();
  // Scoped to main: the dev server's "Compiling..." badge is also a status.
  await expect(page.getByRole("main").getByRole("status")).toHaveText("已建立草稿並產生文案。");

  const editor = page.getByRole("region", { name: "草稿內容" });
  const title = editor.getByLabel("標題");
  await expect(title).toHaveValue(new RegExp(model));
  await expect(editor.getByText("EXIF/GPS 已移除")).toBeVisible();
  await expect(editor.locator(".jadmin-status")).toHaveText("待發布");

  // The unpublished photo is not reachable without the owner session.
  const src = await editor.locator(".jadmin-photos img").first().getAttribute("src");
  expect(src).toMatch(/^\/api\/journal\/photos\/jp_/);
  expect((await page.request.get(src!)).status()).toBe(200);
  expect((await anon.get(src!)).status()).toBe(404);
  const photoBytes = Buffer.from(await (await page.request.get(src!)).body());
  expect(photoBytes.includes(Buffer.from("GPS-LAT"))).toBe(false);

  const publish = editor.getByRole("button", { name: "發布到官網" });
  await expect(publish).toBeDisabled();
  await expect(editor.getByRole("button", { name: "複製 IG 文案＋Hashtags" })).toBeVisible();
  await expect(editor.getByLabel("IG Hashtags")).toHaveValue(/#天母機車行/);

  const finalTitle = `${model} 測試施工紀錄 ${mobile ? "M" : "D"}`;
  await title.fill(finalTitle);
  await editor.getByLabel("已確認無車牌與人臉").check();
  await expect(editor.getByLabel("已確認無車牌與人臉")).toBeChecked();
  await expect(editor.getByLabel("標題")).toHaveValue(finalTitle);
  await editor.getByRole("button", { name: "發布到官網" }).click();
  await expect(page.getByRole("status")).toHaveText("已發布到官網。");
  await expect(editor.locator(".jadmin-status")).toHaveText("已發布");
  expect((await anon.get(src!)).status()).toBe(200);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.goto("/journal");
  const card = page.locator(".journal-card").filter({ hasText: finalTitle });
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(finalTitle);

  const sitemap = await (await anon.get("/sitemap.xml")).text();
  expect(sitemap).toContain(new URL(page.url()).pathname);
  const robots = await (await anon.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Disallow: /api");
  await anon.dispose();
});
