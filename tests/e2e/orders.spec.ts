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
  await click("以店主身分登入");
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
  await page.getByText(/切換技師視角/).click();
  await click("以技師身分登入");
  await expect(page.getByText("NT$")).toHaveCount(0);
  await click("開始施工");
  const session = async () =>
    (
      await page.request.post("/api/demo/line", {
        data: { action: "read", stockView: true, as: "owner" },
      })
    ).json();
  const floor = async () => (await page.request.get("/api/demo/shop")).json();
  await expect(page.getByText(/號工位 · 施工中/)).toBeVisible();
  const active = await session();
  const bay = active.book.orders[0].bay;
  expect((await floor()).states[bay]).toBe("working");
  expect(
    active.store.materials.find(
      (m: { id: string }) => m.id === "universal-wurth-10w40",
    ).stockOnHand,
  ).toBe(15);
  await click("追加工項");
  await page.getByLabel("更換火星塞 數量").selectOption("1");
  await click("送出追加報價");
  await expect(page.getByText("追加待確認", { exact: true })).toBeVisible();
  expect((await floor()).states[bay]).toBe("pending");
  await page.getByText(/切換車主視角/).click();
  await click("拒絕追加");
  await expect(page.getByText("已授權 · NT$ 450")).toBeVisible();
  await page.getByText(/切換技師視角/).click();
  await click("完工待取車");
  await page.getByText(/切換店主視角/).click();
  await click("確認交車");
  expect((await floor()).states[bay]).toBe("free");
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

test("read a label from the materials page, confirm once, then reverse the issue", async ({
  page,
}) => {
  await page.goto("/orders");
  await page.getByRole("button", { name: "使用模擬帳號登入" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "同意報價" }).click();
  await expect(page.getByText("已同意報價", { exact: true })).toBeVisible();
  await page.goto("/admin/materials");
  await page.getByText("查看與下載材料 QR 標籤").click();
  const label = page.getByRole("link", { name: /下載 QR/ });
  await expect(label).toBeVisible();
  const url = await label.getAttribute("href");
  const image = {
    name: "oil.png",
    mimeType: "image/png",
    buffer: Buffer.from(url!.split(",")[1], "base64"),
  };
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "以店主身分登入" }).click();
  const input = page.locator("input[type=file]");
  await input.setInputFiles(image);
  await expect(page.getByText(/庫存 16 → 15/)).toBeVisible();
  await page.getByRole("button", { name: "取消領料" }).click();
  await expect(page.getByText(/已領 0 \/ 1/)).toBeVisible();
  await page.getByRole("button", { name: "模擬掃碼" }).click();
  await page.getByRole("button", { name: "確認領料" }).click();
  await expect(page.getByText(/已領 1 \/ 1/)).toBeVisible();
  await input.setInputFiles(image);
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "不會重複扣庫",
  );
  await page.goto("/admin/materials");
  await expect(page.getByText("現有 15", { exact: true })).toBeVisible();
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "退回 1" }).click();
  await expect(page.getByText(/庫存 16.*已領 0/)).toBeVisible();
});

test("stock camera reads a synthetic QR video and stops before confirmation", async ({
  page,
}) => {
  await page.goto("/admin/materials");
  await page.getByRole("button", { name: "以店主身分登入" }).click();
  await expect(page.locator("#replenish")).toBeVisible();
  await page.getByText("查看與下載材料 QR 標籤").click();
  await expect(page.getByRole("link", { name: /下載 QR/ })).toBeVisible();
  await page.evaluate(() => {
    const canvas =
      document.querySelector<HTMLCanvasElement>(".partlabel canvas")!;
    const stream = canvas.captureStream(12);
    const context = canvas.getContext("2d")!;
    const tick = setInterval(() => {
      if (!stream.active) {
        clearInterval(tick);
        return;
      }
      context.drawImage(canvas, 0, 0);
    }, 80);
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => stream,
    });
    Object.defineProperty(window, "cameraActive", { get: () => stream.active });
  });
  await page.getByRole("button", { name: "掃碼領料" }).click();
  await expect(page.getByRole("status")).toContainText("已辨識");
  expect(await page.evaluate(() => Reflect.get(window, "cameraActive"))).toBe(
    false,
  );
  await expect(page.getByText("現有 16", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "登記領料" }).click();
  await expect(page.getByText("現有 15", { exact: true })).toBeVisible();
});

test("printable sheet filters labels without exposing customer details", async ({
  page,
}) => {
  await page.goto("/admin/materials/labels");
  const labels = page.locator(".labelsheet canvas");
  await expect(labels).toHaveCount(5);
  await page.getByRole("button", { name: "全部材料" }).click();
  await expect(labels).toHaveCount(32);
  await page.getByLabel("篩選標籤").fill("HFD-UNI-OIL-028");
  await expect(labels).toHaveCount(1);
  await expect(page.getByRole("link", { name: /下載 QR/ })).toHaveAttribute(
    "download",
    "HFD-UNI-OIL-028.png",
  );
  for (const media of ["screen", "print"] as const) {
    await page.emulateMedia({ media });
    const box = await labels.boundingBox();
    expect(box?.width).toBeGreaterThan(90);
    expect(box?.width).toBeCloseTo(box!.height, 0);
  }
});
