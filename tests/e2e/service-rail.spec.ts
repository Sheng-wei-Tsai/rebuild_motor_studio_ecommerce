import { expect, test } from "@playwright/test";

test("seven counter services scroll to the last job and back, with a real destination for every job", async ({page}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/services");
  const rail = page.locator("#counter");
  const next = rail.getByRole("button", {name:"下一項服務"});
  await expect(rail.locator("li")).toHaveCount(7);
  for (const link of await rail.locator("li a").all()) {
    const href = await link.getAttribute("href");
    if (href?.startsWith("/services#")) await expect(page.locator(href.slice(9))).toHaveCount(1);
    else expect(href).toBe("tel:+886228735552");
  }
  for (let step = 0; step < 7 && await next.isEnabled(); step++) {
    await next.click();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }
  await expect(next).toBeDisabled();
  await expect(rail.getByText("道路救援", {exact:true})).toBeInViewport();
  await rail.getByRole("button", {name:"上一項服務"}).click();
  await expect(next).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("feedback stays local, including when clipboard access fails", async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {value: {
    writeText: async () => { throw new Error("denied"); },
  }}));
  await page.goto("/services");
  await page.locator(".rail-bottom").getByText("意見回饋").click();
  const field = page.getByLabel("給好發達的話");
  await expect(field).toBeInViewport();
  const requests: string[] = [];
  page.on("request", r => requests.push(r.url() + r.postData()));
  await field.fill("private-feedback-check");
  await page.getByRole("button", {name:"複製留言"}).click();
  await expect(page.locator("#feedback [role=status]")).toContainText("手動複製");
  expect(await field.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)).toBe(22);
  expect(requests.join("")).not.toContain("private-feedback-check");
});
