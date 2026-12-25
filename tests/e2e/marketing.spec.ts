import { expect, test, type Page } from "@playwright/test";

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name !== "mobile") await page.setViewportSize({ width: 1440, height: 1000 });
  // Own rate-limit bucket, so other specs cannot use up the allowance.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `marketing-${testInfo.project.name}-${testInfo.testId}` });
});

for (const path of ["/", "/contact"])
  test(`${path} links to Google Maps without inventing a rating`, async ({ page }, testInfo) => {
    await page.goto(path);
    const section = page.getByRole("region", { name: "車主怎麼說，直接看 Google 地圖" });
    await section.scrollIntoViewIfNeeded();
    const maps = section.getByRole("link", { name: "前往 Google 地圖看車主真實評價" });
    await expect(maps).toBeVisible();
    await expect(maps).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
    await expect(section.getByRole("link", { name: "歡迎留下一則 Google 評論" })).toBeVisible();
    await expect(section).not.toContainText(/★|\d\.\d|\d+\s*則/);
    for (const schema of await page.locator('script[type="application/ld+json"]').allTextContents()) expect(schema).not.toContain("aggregateRating");
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    if (path === "/" && testInfo.project.name === "mobile") await section.screenshot({ path: "test-results/google-reviews-390.png" });
  });

test("a tagged visit is counted by channel only, without cookies", async ({ page, context }) => {
  await page.goto("/guide?utm_source=threads&utm_campaign=ABC-1234");
  const cta = page.getByRole("main").getByRole("link", { name: "預約進廠", exact: true });
  await page.waitForLoadState("networkidle");
  const counted = page.waitForRequest("**/api/marketing/event");
  await cta.click();
  const request = await counted;
  expect(request.postDataJSON()).toEqual({ channel: "threads", event: "booking_click" });
  await expect(page).toHaveURL(/\/booking$/);
  expect((await request.response())?.status()).toBe(204);
  expect(await context.cookies()).toEqual([]);
});

test("a failed counter never blocks the visitor", async ({ page }) => {
  await page.route("**/api/marketing/event", (route) => route.abort());
  await page.goto("/journal?utm_source=ig");
  await page.waitForLoadState("networkidle");
  await page.getByRole("main").getByRole("link", { name: "預約進廠", exact: true }).click();
  await expect(page).toHaveURL(/\/booking$/);
});

test("owner drafts replies, copies them and builds a Google Maps link", async ({ page, context }, testInfo) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  expect((await page.request.get("/api/admin/marketing")).status()).toBe(401);

  await page.goto("/admin");
  await expect(page.locator('a[href="/admin/marketing"]')).toBeVisible();
  await page.goto("/admin/marketing");
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(page.getByRole("heading", { name: "Google 地圖評價串接狀態" })).toBeVisible();
  await expect(page.getByText("尚未連線，官網只顯示前往 Google 地圖的按鈕")).toBeVisible();

  const review = page.getByLabel("評論內容");
  const draft = page.getByLabel("回覆草稿（可修改）");
  await page.getByRole("button", { name: "2 星" }).click();
  await review.fill("煞車修完還是有聲音，等很久");
  await page.getByRole("button", { name: "產生回覆" }).click();
  await expect(draft).toHaveValue(/抱歉[\s\S]*煞車[\s\S]*\(02\) 2873-5552/);

  await page.getByLabel("評論者名稱（選填）").fill("王先生");
  await page.getByRole("button", { name: "5 星" }).click();
  await review.fill("六代勁戰換機油，師傅很細心。ABC-1234");
  await page.getByRole("button", { name: "產生回覆" }).click();
  await expect(draft).toHaveValue(/王先生[\s\S]*六代勁戰[\s\S]*天母/);
  await expect(page.getByText("已遮蔽車牌或聯絡資料")).toBeVisible();
  await draft.fill(`${await draft.inputValue()} 老闆補充`);
  await page.getByRole("button", { name: "複製回覆" }).click();
  await expect(page.getByRole("button", { name: "已複製 ✓" })).toBeVisible();
  expect(await clipboard()).toMatch(/王先生[\s\S]*老闆補充$/);

  await page.getByLabel("目標頁面").selectOption("/check");
  await page.getByLabel("放在哪個管道").selectOption("google_maps");
  await expect(page.getByLabel("專屬連結")).toHaveValue(/\/check\?utm_source=google_maps$/);
  await page.getByRole("button", { name: "複製連結" }).click();
  await expect.poll(clipboard).toMatch(/\/check\?utm_source=google_maps$/);

  const counted = await page.request.post("/api/marketing/event", { data: { channel: "google_maps", event: "booking_click" } });
  expect(counted.status()).toBe(204);
  await page.getByRole("button", { name: "重新整理" }).click();
  await expect(page.getByRole("row", { name: /^Google 地圖/ }).getByRole("cell").first()).not.toHaveText("0");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  if (testInfo.project.name !== "mobile") await page.screenshot({ path: "test-results/marketing-admin-1440.png", fullPage: true });
  else await page.screenshot({ path: testInfo.outputPath("marketing-admin-390.png"), fullPage: true });
});

test("owner can prepare a shareable English entrance without publishing", async ({page}, info) => {
  await page.goto("/admin/marketing");
  await page.getByRole("button", {name:"以示範模式登入"}).click();
  const panel = page.locator(".mk-discovery");
  await panel.getByText("舊官網的英文入口", {exact:true}).click();
  await expect(page.getByLabel("舊站英文入口 HTML")).toHaveValue(/\/en\/check"/);
  await panel.locator("summary").nth(1).click();
  await expect(page.getByLabel("地圖英文網址")).toHaveValue(/\/en\?utm_source=google_maps$/);
  await panel.locator("summary").nth(2).click();
  await expect(page.getByLabel("網站地圖網址")).toHaveValue(/\/sitemap.xml$/);
  await expect(panel).toContainText("尚未設定 HTML 驗證標記");
  await expect(overflow(page)).resolves.toBeLessThanOrEqual(1);
  await panel.screenshot({path:info.outputPath("discovery-"+info.project.name+".png"),scale:"css"});
  await page.getByLabel("目標頁面").selectOption("/en/trade?intent=sell");
  await expect(page.getByLabel("專屬連結")).toHaveValue(/\/en\/trade\?intent=sell&utm_source=google_maps$/);
  await page.getByRole("button", {name:"產生 QR 碼"}).click();
  await expect(page.locator(".mk-builder img")).toHaveAttribute("src",/^data:image\/png/);
});

test("a Maps visitor can ask for the matching service without sending personal details",async ({page})=>{
  const events: unknown[]=[];
  await page.route("**/api/marketing/event",async route=>{
    events.push(route.request().postDataJSON());
    await route.fulfill({status:204});
  });
  await page.goto("/en?utm_source=google_maps&utm_campaign=private");
  await page.getByRole("link",{name:"Scooter emissions test in Tianmu"}).click();
  await expect(page.locator("h1")).toContainText("emissions");
  await page.getByRole("link",{name:/Show in Chinese/}).click();
  await expect(page.locator("#phrase")).toBeInViewport();
  await expect(page.locator("#phrase")).toContainText("驗機車排氣");
  await page.getByRole("link",{name:/Prepare a visit request/}).click();
  await expect(page.locator(".mechanic-note")).toContainText("驗排氣");
  await expect.poll(()=>events).toContainEqual({channel:"google_maps",event:"guide_view"});
  expect(events).toContainEqual({channel:"google_maps",event:"booking_click"});
  expect(events.filter((entry) => (entry as { event: string }).event === "guide_view")).toHaveLength(1);
  expect(JSON.stringify(events)).not.toContain("private");
});
