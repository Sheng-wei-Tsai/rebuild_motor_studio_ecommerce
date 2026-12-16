import { test, expect } from "@playwright/test";
import menu from "../../public/line/rich-menu.demo.json";

test("rich menu preview matches six non-overlapping export targets", async ({
  page,
}) => {
  await page.goto("/line");
  const nav = page.getByRole("navigation", { name: "LINE 圖文選單" });
  await expect(nav.getByRole("link")).toHaveCount(6);
  for (const [i, area] of menu.areas.entries()) {
    expect(area.bounds).toEqual({
      x: (i % 3) * 600,
      y: Math.floor(i / 3) * 600,
      width: 600,
      height: 600,
    });
    await expect(
      nav.getByRole("link", { name: area.action.label }),
    ).toHaveAttribute("href", new URL(area.action.uri).pathname);
  }
  const dimensions = await page.evaluate(async () => {
    const image = new Image();
    image.src = "/line/rich-menu.png";
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  });
  expect(dimensions).toEqual(menu.size);
  await page.getByRole("button", { name: /車主服務/ }).click();
  await expect(nav).toHaveCount(0);
});
test("owner creates, rider approves, shop completes and LINE previews pickup", async ({
  page,
}) => {
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/line");
  await click("使用模擬帳號登入");
  await click("模擬綁定 LINE");
  await click("開啟工單提醒");
  await expect(page.getByText("關閉工單提醒")).toBeVisible();
  await page.getByText(/切換店主演示/).click();
  await click("＋ 新增工單");
  await page.getByLabel("更換機油 數量").selectOption("1");
  await click("送出報價");
  await expect(page.locator("article")).toContainText("HFD-1002");
  await page.goto("/line");
  await expect(page.getByText(/有一份維修報價待確認/)).toBeVisible();
  await page
    .getByRole("navigation", { name: "LINE 圖文選單" })
    .getByRole("link", { name: "我的工單" })
    .click();
  await expect(page.getByRole("button", { name: "同意報價" })).toBeDisabled();
  await page.getByRole("checkbox").check();
  await click("同意報價");
  await expect(page.getByText("已同意報價", { exact: true })).toBeVisible();
  await page.getByText(/切換店主視角/).click();
  await click("開始施工");
  await click("追加工項");
  await page.getByLabel("更換火星塞 數量").selectOption("1");
  await click("送出追加報價");
  await expect(page.getByText("追加待確認", { exact: true })).toBeVisible();
  await page.getByText(/切換車主視角/).click();
  await click("拒絕追加");
  await expect(page.getByText("已授權 · NT$ 450")).toBeVisible();
  await page.getByText(/切換店主視角/).click();
  await click("完工待取車");
  await click("確認交車");
  await expect(page.getByText("已交車", { exact: true })).toBeVisible();
  await page.goto("/line");
  await expect(page.getByText(/愛車已完工/)).toBeVisible();
  await page.goto("/garage");
  await page.getByRole("button", { name: "Vespa Sprint 150" }).click();
  await expect(page.getByText(/HFD-1002/)).toBeVisible();
});
test("a different mock session cannot act on the first session’s quote", async ({
  page,
  request,
}) => {
  const endpoint = "/api/demo/line";
  const login = { data: { action: "login" } };
  const a = await (await request.post(endpoint, login)).json();
  const b = await (await page.request.post(endpoint, login)).json();
  expect(a.demoId).not.toEqual(b.demoId);
  const data = {
    action: "order",
    demoId: a.demoId,
    command: { op: "approve", id: "HFD-1001", version: 1 },
  };
  expect((await page.request.post(endpoint, { data })).status()).toBe(409);
  expect((await request.post(endpoint, { data })).status()).toBe(200);
  const read = await page.request.post(endpoint, { data: { action: "read" } });
  expect((await read.json()).book.orders[0].stage).toBe("quote");
});
