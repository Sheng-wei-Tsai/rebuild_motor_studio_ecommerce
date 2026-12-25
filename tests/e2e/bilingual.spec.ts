import { expect, test } from "@playwright/test";

test("an applicant can switch languages both ways and call the shop", async ({page}) => {
  await page.goto("/about");
  await page.getByRole("link", {name:/了解工作與應徵方式/}).click();
  await expect(page).toHaveURL(/\/careers$/);
  await page.locator(".locale-link").click();
  await expect(page).toHaveURL(/\/en\/careers$/);
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  await expect(page.locator("h1")).toContainText("motorcycle technicians");
  await expect(page.locator(".job-sheet a[href^='tel:']")).toHaveAttribute("href","tel:+886228735552");
  await page.locator(".locale-link").click();
  await expect(page.locator("html")).toHaveAttribute("lang","zh-Hant");
  await expect(page.locator("h1")).toContainText("機車技師");
});

test("a rider can use a local Chinese note and navigate in English", async ({page}) => {
  await page.goto("/en");
  await page.locator(".nav-book").click();
  await expect(page).toHaveURL(/\/en\/booking$/);
  await page.getByLabel("What do you need?").selectOption({label:"Emission Test"});
  await page.getByLabel("Scooter model").fill("Cygnus");
  await expect(page.locator(".mechanic-note")).toContainText("驗排氣");
  await expect(page.locator(".mechanic-note")).toContainText("Cygnus");
  await expect(page).not.toHaveURL(/Cygnus/);
  await page.locator(".locale-link").click();
  await expect(page).toHaveURL(/\/booking$/);
});

test("English menu, opening hours and calendar", async ({page, request}) => {
  await page.goto("/en/services");
  if (await page.locator(".nav-toggle").isVisible()) await page.locator(".nav-toggle").click();
  await page.locator(".nav-main").getByText("Visit us").click();
  await expect(page.locator("main")).toContainText("Sunday");
  await expect(page.locator("main")).toContainText("Closed");
  const date = new Date(Date.now()+10*86_400_000).toISOString().slice(0,10);
  const response = await request.get("/api/care/calendar?lang=en&item=maintenance&date="+date);
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("SUMMARY:Scooter maintenance");
});
