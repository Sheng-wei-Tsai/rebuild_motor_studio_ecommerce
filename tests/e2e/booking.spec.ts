import { expect, test } from "@playwright/test";

test("service choice carries into a local-only phone booking summary", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /日常保養/ }).click();
  await expect(page.getByLabel("服務項目")).toHaveValue("maintenance");
  await expect(page.getByRole("button", { name: /開啟 LINE/ })).toHaveCount(0);
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" || request.url().includes("Sample125"))
      posts.push(request.url());
  });
  await page.getByLabel("品牌").selectOption({ label: "三陽" });
  await page.getByLabel("車型年份").fill("Sample125");
  await page.getByLabel("希望日期").selectOption({ index: 1 });
  await page.getByLabel("希望時段").selectOption("10:00");
  await page.getByRole("button", { name: "整理預約需求" }).click();
  await expect(page.getByRole("status")).toContainText("Sample125");
  await expect(page.getByRole("status")).toContainText("尚未送出預約");
  await expect(page.getByRole("status").locator("a")).toHaveAttribute(
    "href",
    /^tel:/,
  );
  await expect(page.locator("input")).toHaveCount(1);
  expect(posts).toEqual([]);
});

test("booking validation response excludes customer details", async ({
  request,
}) => {
  const response = await request.post("/api/booking", {
    data: {
      serviceId: "maintenance",
      brandId: "sym",
      model: "Sample",
      date: "2027-01-20",
      time: "10:00",
      name: "Test",
      phone: "0900000000",
      lineId: "@example",
    },
  });
  expect(await response.json()).toEqual({ ok: true });
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("booking fields cannot be submitted into the URL", async ({ page }) => {
    await page.goto("/booking");
    await expect(page.locator("form")).toHaveCount(0);
    await page.getByLabel("服務項目").selectOption("maintenance");
    await page.getByLabel("品牌").selectOption({ label: "三陽" });
    await page.getByLabel("希望時段").selectOption("10:00");
    await page.getByLabel("車型年份").fill("Sample125");
    await page.getByLabel("車型年份").press("Enter");
    await page.getByRole("button", { name: "整理預約需求" }).click();
    await expect(page).toHaveURL(/\/booking$/);
    await expect(page.locator('main a[href^="tel:"]')).toBeVisible();
  });
});
