import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, query = "") => {
  await page.goto("/admin/manuals");
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  if (query) await page.goto(`/admin/manuals${query}`);
  await expect(page.getByRole("searchbox")).toBeVisible();
};
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("a technician types a bike and a job and gets the cited value", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page);
  await page.getByRole("searchbox").fill("gp125 火星塞");
  const row = page.getByRole("region", { name: "車型" }).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("SJ25ZA");
  await page.getByRole("searchbox").press("Enter");

  const sheet = page.getByRole("article", { name: "GP 125" });
  const plug = sheet.getByRole("region", { name: "火星塞", exact: true });
  const link = plug.getByRole("link", { name: /GP 125 使用說明書 PDF 第 48 頁/ });
  await expect(link).toHaveAttribute("href", /^https:\/\/[^/]*kymco\.com\.tw\/.+#page=48$/);
  await expect(sheet.getByRole("region", { name: "機油" })).toHaveCount(0);
  await plug.getByRole("button", { name: "複製到日誌" }).first().click();
  await expect(plug.getByRole("button", { name: "已複製" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^參考手冊：GP 125 使用說明書.* PDF 第 \d+ 頁｜https:\/\/.+#page=\d+$/);

  await sheet.getByRole("button", { name: "這台車的全部項目" }).click();
  for (const name of ["機油", "煞車", "診斷系統", "召回", "原廠文件", "本店手冊", "待補"]) await expect(sheet.getByRole("region", { name, exact: true })).toBeVisible();
  await expect(sheet.getByRole("region", { name: "待補" })).toContainText("扭力表");
});

test("it says what is missing instead of offering a near match", async ({ page }) => {
  await open(page, "?q=gp 180");
  await expect(page.getByText("原廠資料待補", { exact: true })).toBeVisible();
  await expect(page.locator(".mx-models")).toHaveCount(0);
  await page.goto("/admin/manuals?brand=honda");
  await expect(page.getByText("本田：沒有逐車型的數值")).toBeVisible();
  await expect(page.getByRole("link", { name: /Honda 使用手冊/ })).toBeVisible();
  await page.goto("/admin/manuals?m=suzuki-sui-125&job=tyre");
  const conflict = page.locator(".mx-group").filter({ hasText: "原廠手冊前後寫法不同" });
  await expect(conflict).toContainText("250");
  await expect(conflict).toContainText("200");
  await expect(conflict.getByRole("link")).toHaveCount(2);
});

test("a fault code leads to the right bike", async ({ page }) => {
  await open(page);
  await page.getByRole("searchbox").fill("P0107");
  const faults = page.getByRole("region", { name: "故障碼 P0107" });
  await expect(faults).toContainText("先選車型");
  await faults.getByRole("button").first().click();
  await expect(page.getByRole("article").getByRole("rowheader", { name: "P0107" }).first()).toBeVisible();
  await page.goBack();
  await expect(faults).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveValue("P0107");
});

test("works from the keyboard, and back returns to the list", async ({ page }) => {
  await open(page);
  await page.getByRole("searchbox").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "三陽" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "光陽" })).toHaveAttribute("aria-pressed", "true");
  const row = page.locator(".mx-models button", { hasText: "SJ25ZA" });
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "GP 125" })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("article")).toHaveCount(0);
  await expect(row).toBeVisible();
});

test("the shop registers its own manual, and only the title goes into a reference", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const title = `測試手冊 ${info.project.name} ${Date.now()}`;
  await open(page, "?m=kymco-gp-125");
  const shop = page.getByRole("region", { name: "本店手冊" });
  await shop.getByText("登記一本手冊").click();
  await shop.getByLabel("書名").fill(title);
  await shop.getByLabel("登記的人").fill("測試技師");
  await shop.getByRole("button", { name: "登記", exact: true }).click();
  await expect(shop.getByRole("alert")).toContainText("放在哪裡");
  await shop.getByLabel("放在哪裡").fill("辦公室");
  await shop.getByLabel(/私人連結/).fill("https://drive.example/private");
  await shop.getByRole("button", { name: "登記", exact: true }).click();
  const row = shop.getByRole("listitem").filter({ hasText: title });
  await expect(row).toContainText("放在：辦公室");
  await row.getByRole("button", { name: "複製到日誌" }).click();
  await expect(row.getByRole("button", { name: "已複製" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`參考手冊：${title}`);
  await row.getByRole("button", { name: "刪除登記" }).click();
  await row.getByRole("button", { name: "確定刪除登記" }).click();
  await expect(row).toHaveCount(0);
});

test("a changed source is flagged, and needs a name to clear", async ({ page }) => {
  let state: Record<string, unknown> = { result: "changed", checkedAt: "2026-12-20T19:30:00Z", changedAt: "2026-12-20T19:30:00Z", confirmedAt: null, confirmedBy: null, outcome: null, note: null };
  let sent: Record<string, unknown> | null = null;
  await page.route("**/api/admin/manuals", async (route) => {
    if (route.request().method() === "POST") {
      sent = route.request().postDataJSON();
      state = { ...state, result: "ok", changedAt: null, confirmedAt: "2099-01-01T00:00:00Z", confirmedBy: sent!.by, outcome: sent!.outcome, note: sent!.note };
      return route.fulfill({ json: { ok: true } });
    }
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const data = await response.json();
    const id = data.models.find((m: { id: string }) => m.id === "kymco-gp-125").docs[0];
    return route.fulfill({ response, json: { ...data, states: [{ id, ...state }] } });
  });
  await open(page);
  const review = page.getByRole("region", { name: "待核對" });
  await expect(review.getByRole("heading", { name: "原廠來源有變動，請技師核對" })).toBeVisible();
  await review.getByRole("button", { name: "數值要更新" }).click();
  expect(sent).toBeNull(); // the name is required
  await page.goto("/admin/manuals?m=kymco-gp-125&job=plug");
  await expect(page.getByText("來源有變動，用之前先打開原廠頁核對。").first()).toBeVisible();
  await review.getByLabel("核對的技師").fill("王師傅");
  await review.getByRole("button", { name: "數值要更新" }).click();
  await expect(review).toHaveCount(0);
  expect(sent).toMatchObject({ action: "confirm", by: "王師傅", outcome: "needs_update", changedAt: "2026-12-20T19:30:00Z" });
  await expect(page.getByText("先以原廠文件為準").first()).toBeVisible();
  await expect(page.locator(".mx-group dd")).toHaveCount(0); // the old number is no longer offered
});

test("fits every width, with targets a gloved finger can hit", async ({ page }) => {
  await open(page);
  const widths = test.info().project.name === "mobile" ? [360, 390, 768] : [768, 1440, 1920];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const query of ["", "?brand=yamaha&job=oil", "?m=kymco-gp-125", "?m=yamaha-cygnus-xr&job=diag", "?q=P0107"]) {
      await page.goto(`/admin/manuals${query}`);
      await expect(page.getByRole("searchbox")).toBeVisible();
      expect(await overflow(page), `${width} ${query}`).toBeLessThanOrEqual(0);
      const small = await page.locator(".mx :is(a,button,input,select,summary):visible").evaluateAll((all) => all.map((e) => [e.textContent, Math.round(e.getBoundingClientRect().height)] as const).filter(([, h]) => h < 44));
      expect(small, `${width} ${query}`).toEqual([]);
    }
  }
});
