import { expect, test, type Page } from "@playwright/test";

const field = (page: Page) => page.getByRole("searchbox", { name: "車款、零件或料號" });
const inBike = (page: Page) => page.getByRole("searchbox", { name: "品名或料號" });
const hits = (page: Page) => page.getByRole("list", { name: "找到的零件" }).locator(".qx-hit");
const signIn = async (page: Page) => {
  await page.goto("/admin/quote");
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(field(page)).toBeVisible();
};
const pickBike = async (page: Page, model: string) => {
  await field(page).fill(model);
  await page.getByRole("list", { name: "車款" }).getByRole("button", { name: model }).first().click();
  await expect(inBike(page)).toBeVisible();
};
const total = (page: Page) => page.getByRole("status", { name: "合計" });
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("hfd-parts-habits") ?? "{}"));

test("a part is found before its bike, and only offered for bikes the factory lists", async ({ page }) => {
  await signIn(page);
  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/")) asked.push(r.url()); });
  await field(page).fill("活力火星塞"); // no space
  await expect(hits(page)).toHaveCount(1);
  await expect(hits(page)).toContainText("列在 三陽 活力 125 FX12T5");
  await expect(hits(page).locator("mark")).toHaveText(["火星塞"]);
  expect(asked).toEqual([]); // a keystroke never asks the server

  await hits(page).getByRole("button", { name: /LR7D/ }).first().click();
  const which = page.locator(".qx-which");
  await expect(which).toContainText("哪一台？");
  await expect(which.getByRole("button", { name: /NXC125/ })).toHaveCount(0);
  await which.getByRole("button", { name: "三陽 活力 125 FX12T5" }).click();
  await expect(page.locator(".qx-parts h2")).toHaveText("三陽 活力 125 FX12T5");
  await expect(page.getByRole("checkbox", { name: /LR7D/ })).toBeChecked();
  await expect(total(page)).toContainText("1 項待確認");

  // Another maker's part is named with its bikes, and cannot be added.
  await inBike(page).fill("4C6-E7641");
  await expect(page.getByText("原廠沒有把這些列給這台車")).toBeVisible();
  await expect(page.locator(".qx-elsewhere")).toContainText("4C6-E7641-00");
  await expect(page.locator(".qx-elsewhere").getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("shop words find the printed word and say so", async ({ page }) => {
  await signIn(page);
  await field(page).fill("煞車皮");
  await expect(page.locator(".qx-bike .qx-count")).toContainText("也找了「剎車片組」「剎車塊組」");
  await expect(hits(page).first()).toContainText(/剎車[片塊]組/);
});

test("half-typed Chinese is not searched, and its Enter picks nothing", async ({ page, context }) => {
  await signIn(page);
  const ime = await context.newCDPSession(page);
  const compose = (text: string) => ime.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
  await field(page).focus();
  const before = await page.locator(".qx-bike .qx-count").innerText();
  // 倉頡 shows its keys as real characters while composing, 注音 shows syllables.
  for (const half of ["ㄏ", "ㄏㄨ", "ㄏㄨㄛˇ", "火"]) {
    await compose(half);
    await expect(field(page)).toHaveValue(half);
    expect(await page.locator(".qx-bike .qx-count").innerText()).toBe(before);
  }
  // The Enter that ends it: the browser marks it with key code 229.
  await field(page).evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true } as KeyboardEventInit)));
  await field(page).evaluate((el) => (el as HTMLInputElement).form!.requestSubmit());
  await expect(field(page)).toBeFocused();
  await ime.send("Input.insertText", { text: "火星塞" });
  await expect(field(page)).toHaveValue("火星塞"); // nothing lost, nothing doubled
  await expect(hits(page).first()).toContainText("火星塞");
  await expect(total(page)).toContainText("還沒有項目");

  // Android composes plain letters and digits as well. Those are searched at once.
  await field(page).fill("");
  await compose("LR7");
  await expect(hits(page).first()).toContainText("LR7D");
});

test("a barcode scanner adds the part, and the next scan replaces the last", async ({ page }) => {
  await signIn(page);
  await pickBike(page, "活力 125 FX12T5");
  await inBike(page).focus();
  await page.keyboard.type("LR7D");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("checkbox", { name: /LR7D/ })).toBeChecked();
  await expect(inBike(page)).toBeFocused();
  await page.keyboard.type("gtx7abs"); // without its dash
  await expect(inBike(page)).toHaveValue("gtx7abs");
  await page.keyboard.press("Enter");
  await expect(total(page)).toContainText("2 項待確認");
  // Scanned twice: it stays, and says so.
  await page.keyboard.type("GTX7A-BS");
  await page.keyboard.press("Enter");
  await expect(page.getByText("已在估價裡")).toBeVisible();
  await expect(total(page)).toContainText("2 項待確認");
  // A number that is not listed for this bike adds nothing.
  await page.keyboard.type("4C6-E7641-00");
  await page.keyboard.press("Enter");
  await expect(total(page)).toContainText("2 項待確認");
});

test("everything works from the keyboard", async ({ page }) => {
  await signIn(page);
  await field(page).focus();
  await page.keyboard.type("FX12T5");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("list", { name: "車款" }).getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field(page)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(inBike(page)).toBeVisible();
  await inBike(page).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("checkbox").nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("checkbox").nth(1)).toBeChecked();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(inBike(page)).toBeFocused();
});

test("common words and parts come back before anything is typed, and can be cleared", async ({ page }) => {
  await signIn(page);
  const words = page.getByRole("group", { name: "常用字" });
  await expect(words.getByRole("button").first()).toHaveText("火星塞");
  await field(page).fill("活力 電瓶");
  await hits(page).getByRole("button", { name: /GTX7A-BS/ }).first().click();
  await page.locator(".qx-which").getByRole("button", { name: /FX12T5/ }).click();
  await page.locator(".qx-parts").getByRole("button", { name: /^釘在常用：.*LR7D/ }).click();

  const saved = await kept(page);
  expect(Object.keys(saved.words)).toEqual(["活力 電瓶"]);
  expect(Object.keys(saved.parts)).toEqual(["SYM:GTX7A-BS"]);
  expect(saved.pins).toEqual(["SYM:LR7D"]);
  expect(Object.keys(saved).sort()).toEqual(["parts", "pins", "words"]);

  page.on("dialog", (d) => d.accept()); // the open quote asks before a reload
  await page.reload();
  await expect(words.getByRole("button").first()).toHaveText("活力 電瓶");
  const common = page.getByRole("list", { name: "常用零件" }).locator(".qx-hit");
  await expect(common.first()).toContainText("LR7D"); // pinned
  await expect(common.nth(1)).toContainText("GTX7A-BS");
  await words.getByRole("button", { name: "活力 電瓶" }).click();
  await expect(hits(page).first()).toBeVisible();

  await page.getByRole("button", { name: "清除", exact: true }).click();
  await page.getByRole("button", { name: "清除常用" }).click();
  await expect(common).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("hfd-parts-habits"))).toBeNull();
});

test("a phone number or plate in the field is never kept", async ({ page }) => {
  await signIn(page);
  await pickBike(page, "活力 125 FX12T5");
  for (const q of ["0912345678", "ABC-1234"]) {
    await inBike(page).fill(q);
    await page.keyboard.press("Enter");
  }
  expect(JSON.stringify(await kept(page))).not.toMatch(/0912|1234/);
});

test("signed out, the catalogue is gone from the page and the browser gives no copy", async ({ page, context }) => {
  await signIn(page);
  const stored = () => page.evaluate(async () => [
    (await caches.keys()).length,
    await fetch("/api/admin/quote", { cache: "only-if-cached", mode: "same-origin" }).then((r) => r.status, () => 0),
  ]);
  expect(await stored()).toEqual([1, 0]); // our own copy, none in the HTTP cache
  // The second visit downloads nothing but the answer that it is still the same.
  const again = page.waitForResponse("**/api/admin/quote");
  await page.reload();
  await expect(field(page)).toBeVisible();
  expect((await again).status()).toBe(304);
  await page.getByRole("button", { name: "登出" }).click();
  await expect(page.getByRole("button", { name: "以示範模式登入" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  expect(await stored()).toEqual([0, 0]);

  // Signed out somewhere else: found out as soon as this page is looked at again.
  await page.getByRole("button", { name: "以示範模式登入" }).click();
  await expect(field(page)).toBeVisible();
  await context.clearCookies();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("region", { name: "重新登入" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  expect(await stored()).toEqual([0, 0]);
});

test("the results stay in place while typing", async ({ page }) => {
  await signIn(page);
  const top = () => page.locator("#qx-found").evaluate((el) => el.getBoundingClientRect().top + scrollY);
  await field(page).focus();
  const from = await top();
  for (const char of "煞車皮 4C6") {
    await page.keyboard.insertText(char);
    expect(await top()).toBe(from);
  }
});

test("the stock page finds the same way, and opens a scanned number", async ({ page }) => {
  await page.goto("/admin/stock");
  const search = page.getByLabel("搜尋材料");
  const line = page.locator("button.partLine");
  await expect(line).toHaveCount(24);
  await search.fill("迪爵火星塞");
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("LR7D");
  await expect(line).toContainText(/迪爵 .* 等 \d+ 款/);
  await search.fill("皮帶");
  await expect(line.first()).toBeVisible();
  await search.fill("4c6e764100");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("4C6-E7641-00");
  await dialog.getByRole("button", { name: "釘選" }).click();
  await dialog.getByRole("button", { name: "關閉" }).click();
  await page.reload(); // the list only moves on the next visit, never under a thumb
  await expect(line.first()).toContainText("★");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
