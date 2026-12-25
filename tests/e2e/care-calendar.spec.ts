import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("a rider saves the next service in the phone, and the mileage never leaves the page", async ({ page }, info) => {
  const sent: string[] = [];
  page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`));
  await page.goto("/care");
  await expect(page.getByRole("heading", { level: 1, name: "保養行事曆" })).toBeVisible();
  await page.getByLabel("現在里程（公里）").fill("41237");
  await page.getByLabel("下次保養里程").fill("41937");
  await page.getByLabel("每週大約騎幾公里").fill("70");
  await expect(page.getByRole("status").filter({ hasText: "這是估算" })).toBeVisible();
  const date = await page.getByLabel(/^提醒日期/).inputValue();

  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "加入手機行事曆" }).click()]);
  expect(file.suggestedFilename()).toBe(`haofada-maintenance-${date}.ics`);
  const ics = (await readFile(await file.path(), "utf8")).replace(/\r\n /g, "");
  expect(ics).toContain(`DTSTART;TZID=Asia/Taipei:${date.replaceAll("-", "")}T100000`);
  expect(ics).toContain("/booking?service=maintenance&utm_source=direct");
  expect(ics).not.toMatch(/41237|41937/);
  await expect(page.getByRole("link", { name: "加入 Google 日曆" })).toHaveAttribute("href", new RegExp(`dates=${date.replaceAll("-", "")}T100000`));
  expect(sent.join("\n")).not.toMatch(/41237|41937/);

  await page.getByLabel("下次保養里程").fill("100");
  await expect(page.getByRole("alert").filter({ hasText: "要比現在大" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/care-${info.project.name}.png`, fullPage: true });
});

test("the printed link opens on the inspection, keeps LINE as its channel and leads to the right booking", async ({ page }) => {
  await page.goto("/care?item=emission-test&utm_source=line");
  await expect(page.getByRole("radio", { name: "排氣定檢" })).toBeChecked();
  await page.getByLabel("行照上的發照月份").selectOption("3");
  await expect(page.getByRole("status").filter({ hasText: "可以驗的期間" })).toContainText(/2 月 1 日到 \d+ 年 4 月 30 日/);
  await expect(page.getByRole("link", { name: "加入手機行事曆" })).toHaveAttribute("href", /item=emission-test&date=[\d-]+&from=line$/);
  await expect(page.getByRole("link", { name: "環境部公告" })).toHaveAttribute("href", /moenv\.gov\.tw/);
  await page.getByLabel(/^提醒日期/).fill("2020-01-01");
  await expect(page.getByRole("link", { name: "加入手機行事曆" })).toHaveCount(0);
  await page.getByRole("main").getByRole("link", { name: "預約進廠" }).click();
  await expect(page).toHaveURL(/\/booking\?service=emission-test$/);
});

test("the guide and the menu lead to the calendar", async ({ page }) => {
  await page.goto("/guide");
  await expect(page.getByRole("main").getByRole("link", { name: "保養行事曆" })).toHaveAttribute("href", "/care");
});
