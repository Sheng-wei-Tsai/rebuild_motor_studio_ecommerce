import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, request as playwrightRequest, test, type APIRequestContext, type Page } from "@playwright/test";

// The phone page, used the way the shop uses it: real photo files, several at a time.
const SHOTS = process.env.SHOTS_DIR ?? "test-results/post";
const service = path.join(__dirname, "../../public/cases/vespa-gts300-major-service");
/** The shop's own workshop photos: 4:3, both ways up. */
const photos = (n: number, from = 0) => readdirSync(service).filter((f) => f.endsWith(".jpg")).sort().slice(from, from + n).map((f) => path.join(service, f));
const heic = { name: "IMG_2041.HEIC", mimeType: "image/heic", buffer: readFileSync(path.join(__dirname, "../fixtures/phone.heic")) };

const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
/** Every photo on screen has to have arrived, not only been asked for. */
const shot = async (page: Page, name: string, fullPage = true) => {
  await expect.poll(() => page.evaluate(() => [...document.images].filter((i) => {
    const box = i.getBoundingClientRect();
    return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth && !(i.complete && i.naturalWidth > 0);
  }).map((i) => i.currentSrc || i.src))).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}.png`, fullPage });
};

async function admin(baseURL: string): Promise<APIRequestContext> {
  const context = await playwrightRequest.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
  expect((await context.post("/api/admin/session", { data: { action: "demo" } })).ok()).toBe(true);
  return context;
}
async function signIn(page: Page, baseURL: string) {
  const desk = await admin(baseURL);
  const { link } = await (await desk.post("/api/admin/devices", { data: { action: "link" } })).json();
  await page.goto(`/post${new URL(link).hash}`);
  await expect(page.getByRole("button", { name: /維修日誌/ })).toBeVisible();
  return desk;
}

// The desktop run stands in for the smallest phone.
test.beforeEach(async ({ page }, info) => {
  if (info.project.name === "desktop") await page.setViewportSize({ width: 360, height: 740 });
});

test("a phone signs in once, by link or by code, and can be turned off", async ({ page, baseURL, browser }) => {
  await page.goto("/post");
  await expect(page.getByRole("heading", { name: "登入這支手機" })).toBeVisible();
  await expect(page.locator(".site-header")).toBeHidden();
  await fits(page);
  await shot(page, "login");
  await page.getByLabel("代碼").fill("0000 0000");
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(page.locator(".post-login [role=alert]")).toBeVisible();

  const desk = await signIn(page, baseURL!);
  expect(page.url()).not.toContain("login=");
  await page.reload();
  await expect(page.getByRole("button", { name: /二手車/ })).toBeVisible();
  await page.getByText("放到手機主畫面").click();
  await page.getByRole("button", { name: "產生登入代碼" }).click();
  const code = (await page.locator(".post-code strong").textContent())!;
  expect(code).toMatch(/^\d{4} \d{4}$/);
  await fits(page);
  await shot(page, "home-code");

  // A second phone uses the code. It works once.
  const other = await browser.newContext({ baseURL });
  const second = await other.newPage();
  await second.goto("/post");
  await second.getByLabel("代碼").fill(code);
  await second.getByRole("button", { name: "登入", exact: true }).click();
  await expect(second.getByRole("button", { name: /新車/ })).toBeVisible();
  const third = await browser.newContext({ baseURL });
  expect((await third.request.post("/api/post/login", { data: { secret: code.replace(" ", "") }, headers: { origin: baseURL! } })).ok()).toBe(false);

  // The shop turns every phone off: the next request is refused.
  const { devices } = await (await desk.get("/api/admin/devices")).json();
  for (const d of devices) await desk.post("/api/admin/devices", { data: { action: "revoke", id: d.id } });
  await second.reload();
  await expect(second.getByRole("heading", { name: "登入這支手機" })).toBeVisible();
  await other.close();
  await third.close();
  await desk.dispose();
});

test("a workshop post: many photos at once with an iPhone file, preview, publish", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await signIn(page, baseURL!);
  await fits(page);
  await shot(page, "home");
  await page.getByRole("button", { name: /維修日誌/ }).click();
  await shot(page, "compose-empty");

  const sent: number[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/post/photo")) sent.push(r.postDataBuffer()?.length ?? 0);
  });
  await page.locator('input[type="file"]').setInputFiles(photos(7));
  await page.locator('input[type="file"]').setInputFiles(heic);
  await page.getByLabel("做了什麼").fill("偉士牌 GTS300 大保養，換機油、清傳動");
  await expect(page.locator(".post-photos li")).toHaveCount(8);
  await expect(page.locator('.post-photos li[data-state="done"]')).toHaveCount(8, { timeout: 40_000 });
  expect(Math.max(...sent)).toBeLessThan(4_500_000);
  await fits(page);
  await shot(page, "compose");

  await page.getByRole("button", { name: "看預覽" }).click();
  await expect(page.locator(".post-big li")).toHaveCount(8);
  // The photos are private until they are published, and arrive in the order they were picked.
  const srcs = await page.locator(".post-big img").evaluateAll((all) => all.map((i) => (i as HTMLImageElement).getAttribute("src")!));
  const stranger = await playwrightRequest.newContext({ baseURL });
  expect((await stranger.get(srcs[0])).status()).toBe(404);
  expect((await page.request.get(srcs[7])).headers()["content-type"]).toBe("image/webp");
  await page.locator(".post-big button").nth(2).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await shot(page, "zoom", false);
  await page.getByRole("button", { name: "當封面" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator(".post-big img").first()).toHaveAttribute("src", srcs[2]);

  const publish = page.getByRole("button", { name: "發布到官網" });
  await expect(publish).toBeDisabled();
  await fits(page);
  await shot(page, "review");
  await page.getByLabel("照片我都看過，沒有車牌和人臉").check();
  await publish.click();
  await expect(page.getByRole("heading", { name: "已經在官網上了" })).toBeVisible();
  await shot(page, "done");
  const live = await page.getByRole("link", { name: "打開看看" }).getAttribute("href");
  expect(live).toMatch(/^\/journal\//);
  expect((await stranger.get(live!)).status()).toBe(200);
  const english = await stranger.get("/en" + live);
  expect(english.status()).toBe(200);
  expect(await english.text()).toContain("Original notes in Chinese");
  expect((await stranger.get(srcs[0])).status()).toBe(200);
  await stranger.dispose();
});

test("photos survive a lost connection and a closed page, and are never sent twice", async ({ page, baseURL, context }) => {
  test.setTimeout(90_000);
  await signIn(page, baseURL!);
  await page.getByRole("button", { name: /二手車/ }).click();
  let through = 0;
  await page.route("**/api/post/photo?*", async (route) => {
    // The second one reaches the site, but its answer is lost on the way back.
    if (++through === 2) {
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await page.locator('input[type="file"]').setInputFiles(photos(3));
  await expect(page.locator('.post-photos li[data-state="done"]')).toHaveCount(3, { timeout: 30_000 });
  expect(through).toBeGreaterThanOrEqual(4);

  await context.setOffline(true);
  await page.locator('input[type="file"]').setInputFiles(photos(3, 3));
  await page.getByLabel("車名、年份、里程、價格").fill("測試車 125 2019 23000公里");
  await expect(page.locator(".post-photos li")).toHaveCount(6);
  await expect(page.getByRole("button", { name: /照片上傳中/ })).toBeDisabled();
  await page.waitForTimeout(1500);
  await shot(page, "offline");

  // The phone is put away and picked up again later, with a signal.
  await page.unroute("**/api/post/photo?*");
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole("heading", { name: "還沒傳完" })).toBeVisible();
  await shot(page, "resume");
  await page.getByRole("button", { name: /繼續/ }).click();
  await expect(page.getByLabel("車名、年份、里程、價格")).toHaveValue("測試車 125 2019 23000公里");
  await expect(page.locator('.post-photos li[data-state="done"]')).toHaveCount(6, { timeout: 30_000 });
  await page.getByRole("button", { name: "看預覽" }).click();
  await expect(page.locator(".post-big li")).toHaveCount(6);
  await page.getByRole("button", { name: "不要這篇了" }).click();
  await expect(page.getByRole("button", { name: /二手車/ })).toBeVisible();
});

test("a used bike goes up, is corrected, sold and taken down from the phone", async ({ page, baseURL, browser }, info) => {
  test.setTimeout(120_000);
  const desk = await signIn(page, baseURL!);
  await page.getByRole("button", { name: /二手車/ }).click();
  await page.locator('input[type="file"]').setInputFiles(photos(5, 1));
  await page.getByLabel("車名、年份、里程、價格").fill("測試車 GTS300 2019 45000元");
  await expect(page.locator('.post-photos li[data-state="done"]')).toHaveCount(5, { timeout: 30_000 });
  await page.getByRole("button", { name: "看預覽" }).click();
  await expect(page.getByLabel("年份（西元）")).toHaveValue("2019");
  await expect(page.getByLabel("價格（元）")).toHaveValue("45000");
  // Nobody said the mileage, so nothing is filled in.
  await expect(page.getByLabel("里程（公里）")).toHaveValue("");
  await expect(page.getByLabel("里程（公里）")).toHaveAttribute("placeholder", "空白會顯示「請洽門市」");
  await page.getByLabel("價格（元）").fill("46,000");
  await fits(page);
  await shot(page, "review-bike");
  await page.getByLabel("照片我都看過，沒有車牌和人臉").check();
  await page.getByRole("button", { name: "發布到官網" }).click();
  await expect(page.getByRole("heading", { name: "已經在官網上了" })).toBeVisible();
  const live = (await page.getByRole("link", { name: "打開看看" }).getAttribute("href"))!;
  expect(live).toMatch(/^\/used-bikes\/u-/);

  // What a customer sees, on a phone and on a desk.
  const visitor = await browser.newContext({ baseURL });
  const site = await visitor.newPage();
  await site.goto(live);
  await site.locator(".locale-link").click();
  await expect(site).toHaveURL(new URL("/en"+live,baseURL).href);
  await expect(site.getByRole("main")).toContainText("NT$ 46,000");
  await site.locator(".locale-link").click();
  await expect(site).toHaveURL(new URL(live,baseURL).href);
  const problems: string[] = [];
  site.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  const sizes = info.project.name === "mobile" ? [390, 768] : [360, 1440, 1920];
  for (const width of sizes) {
    await site.setViewportSize({ width, height: width < 700 ? 800 : 1000 });
    await site.goto(live);
    const main = site.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "測試車 GTS300" })).toBeVisible();
    await expect(main.getByText("NT$ 46,000")).toBeVisible();
    await expect(main.locator("dl")).toContainText("里程請洽門市");
    await expect(main.getByRole("link", { name: /^致電/ })).toHaveAttribute("href", /^tel:/);
    await expect(main.getByRole("link", { name: "預約看車" })).toHaveAttribute("href", /service=used-bike-trade&bike=/);
    await fits(site);
    await site.waitForLoadState("networkidle");
    await shot(site, "bike");
    await site.goto("/used-bikes");
    await expect(site.getByText("店裡現在有 1 台")).toBeVisible();
    await fits(site);
    await site.waitForLoadState("networkidle");
    await shot(site, "used-bikes");
  }
  await site.goto(live);
  const gallery = site.getByRole("region", { name: "測試車 GTS300的照片" });
  await gallery.getByRole("link").first().focus();
  await site.keyboard.press("Enter");
  const viewer = site.getByRole("dialog");
  await expect(viewer.getByRole("img", { name: /照片 1$/ })).toBeVisible();
  await site.keyboard.press("ArrowRight");
  await expect(viewer.getByRole("img", { name: /照片 2$/ })).toBeVisible();
  await site.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  const ld = (await site.locator('script[type="application/ld+json"]').allTextContents()).flatMap((t) => JSON.parse(t));
  const schema = ld.find((x) => Array.isArray(x["@type"]) && x["@type"].includes("Motorcycle"));
  expect(schema).toMatchObject({ offers: { price: 46000, availability: "https://schema.org/InStock" }, itemCondition: "https://schema.org/UsedCondition" });
  expect(schema).not.toHaveProperty("mileageFromOdometer");
  expect(await (await visitor.request.get("/sitemap.xml")).text()).toContain(live);

  // Sold: one tap on the phone, and the site says so on the next visit.
  await page.getByRole("button", { name: "再發一篇" }).click();
  await expect(page.getByRole("heading", { name: "店裡的車" })).toBeVisible();
  await shot(page, "home-stock");
  const row = page.locator(".post-stock li").filter({ hasText: "上架中" });
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: "已售出" }).click();
  await expect(page.getByRole("status").filter({ hasText: "官網已更新" })).toBeVisible();
  await site.goto(live);
  await expect(site.getByRole("heading", { name: "這台車已經賣出" })).toBeVisible();
  await expect(site.getByRole("main").getByText("NT$")).toHaveCount(0);
  await shot(site, "bike-sold");
  await site.goto("/en"+live);
  await expect(site.getByRole("heading",{name:"Sold",exact:true})).toBeVisible();
  await expect(site.getByRole("main")).not.toContainText("NT$");
  await site.goto("/used-bikes");
  await expect(site.getByRole("heading", { name: "最近售出" })).toBeVisible();
  await shot(site, "used-bikes-sold");
  expect(problems.filter((p) => !/status of 404/.test(p))).toEqual([]);

  // Taken down from the admin desk, which also leaves the shelf empty for the other tests.
  expect((await desk.post("/api/admin/vehicles", { data: { action: "unlisted", id: live.split("/").pop() } })).ok()).toBe(true);
  expect((await visitor.request.get(live)).status()).toBe(404);
  expect((await visitor.request.get("/en"+live)).status()).toBe(404);
  await visitor.close();
  await desk.dispose();
});

test("the admin desk adds a new bike, which joins the catalogue", async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name === "mobile" ? 390 : 1440, height: 900 });
  await page.goto("/admin/vehicles");
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "二手車、新車" })).toBeVisible();
  await page.getByLabel("種類").selectOption("new");
  await page.getByLabel("一句話").fill("JET SL 158 黑 98000元");
  await page.getByRole("button", { name: "建立草稿" }).click();
  const editor = page.getByRole("region", { name: "車輛內容" });
  await expect(editor.getByLabel("價格（元）")).toHaveValue("98000");
  await editor.locator('input[type="file"]').setInputFiles([...photos(2, 4).map((f) => ({ name: path.basename(f), mimeType: "image/jpeg", buffer: readFileSync(f) })), heic]);
  await expect(editor.locator("figure")).toHaveCount(3, { timeout: 20_000 });
  const publish = editor.getByRole("button", { name: "上架到官網" });
  await expect(publish).toBeDisabled();
  await editor.getByLabel("已確認無車牌與人臉").check();
  await publish.click();
  await expect(page.getByRole("main").getByRole("status").first()).toHaveText("已上架到官網。");
  await page.getByRole("button", { name: "讓一支手機登入" }).click();
  await expect(page.getByAltText("登入用 QR code")).toBeVisible();
  await fits(page);
  await shot(page, "admin-vehicles");

  await page.goto("/new");
  const here = page.getByRole("region", { name: "店裡現車" });
  await expect(here.getByRole("heading", { name: "JET SL 158" })).toBeVisible();
  await expect(page.locator(".new-bike-here")).toHaveCount(1);
  await fits(page);
  await page.waitForLoadState("networkidle");
  await shot(page, "new");
  await here.getByRole("link").click();
  await page.waitForURL(/\/new\/n-/);
  await expect(page.getByRole("link", { name: /原廠規格/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await shot(page, "new-bike");
  const original = page.url();
  await page.locator(".locale-link").click();
  await expect(page).toHaveURL(/\/en\/new\/n-/);
  await expect(page.getByRole("main")).toContainText("JET SL 158");
  await page.locator(".locale-link").click();
  await expect(page).toHaveURL(original);
  const id = page.url().split("/").pop();
  const gone = await page.request.post("/api/admin/vehicles", { data: { action: "unlisted", id }, headers: { origin: new URL(page.url()).origin } });
  expect(gone.ok()).toBe(true);
});
