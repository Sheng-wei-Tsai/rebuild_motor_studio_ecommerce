import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer, type AddressInfo } from "node:net";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { BOOKING_CONSENT_VERSION, bookingDays } from "../../src/lib/booking";
import { newBookingToken } from "../../src/lib/booking/token";
import { DEAD } from "./desk";

const secret = () => randomBytes(32).toString("hex");
const form = () => ({
  token: newBookingToken(), serviceId: "maintenance", brandId: "sym", model: "Sample", note: "", name: "Test", phone: "0900000000",
  date: bookingDays(new Date())[2].isoDate, time: "10:00", consent: true,
});

async function phoneOnly(page: Page, request: APIRequestContext, base: string) {
  const response = await request.post(`${base}/api/booking`, { data: form() });
  expect(response.status()).toBe(503);
  expect((await response.json()).ok).toBe(false);
  const link = await request.post(`${base}/api/booking/manage`, { data: { token: newBookingToken(), action: "view" } });
  expect((await link.json()).ok).toBe(false);
  expect((await page.goto(`${base}/booking`))?.status()).toBe(200);
  await expect(page.getByRole("button", { name: "整理預約需求" })).toBeVisible();
  await expect(page.getByRole("button", { name: "送出預約需求" })).toHaveCount(0);
  await expect(page.getByLabel("聯絡電話")).toHaveCount(0);
  await expect(page.locator('main a[href^="tel:"]').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test("intake left at its default offers the phone only", async ({ page, request, baseURL }, info) => {
  await phoneOnly(page, request, baseURL!.replace(/\/$/, ""));
  await page.screenshot({ path: `test-results/prod/booking-${info.project.name}.png`, fullPage: true });
  expect((await request.get(`${DEAD}/api/admin/bookings`)).status()).toBe(401);
  expect((await request.get("/api/cron/booking-retention")).status()).toBe(404); // nothing erases by itself
  await page.goto("/booking/status");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  await expect(page.getByRole("status")).toContainText("這條連結無效或已過期");
});

for (const [name, database] of [["no database", ""], ["an unreachable database", "http://127.0.0.1:31999"]]) {
  test.describe(`intake switched on with ${name}`, () => {
    let server: ChildProcess;
    let base = "";
    test.beforeAll(async ({ playwright }) => {
      const port = await new Promise<number>((resolve) => {
        const probe = createServer().listen(0, "127.0.0.1", () => {
          const { port } = probe.address() as AddressInfo;
          probe.close(() => resolve(port));
        });
      });
      base = `http://127.0.0.1:${port}`;
      server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
        stdio: "ignore",
        env: {
          ...process.env, NODE_ENV: "production", BOOKING_ONLINE_ENABLED: "true", BOOKING_NOTICE_APPROVED: BOOKING_CONSENT_VERSION,
          SUPABASE_URL: database, SUPABASE_SERVICE_ROLE_KEY: database && secret(), ADMIN_RP_ID: "desk.localhost", ADMIN_ORIGIN: `http://desk.localhost:${port}`, NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
          LINE_CHANNEL_ACCESS_TOKEN: "", LINE_OWNER_USER_IDS: "",
        },
      });
      const request = await playwright.request.newContext();
      await expect.poll(() => request.get(`${base}/robots.txt`).then((r) => r.status(), () => 0), { timeout: 30_000 }).toBe(200);
      await request.dispose();
    });
    test.afterAll(() => void server?.kill());

    test("falls back to the phone and never reports success", async ({ page, request }) => phoneOnly(page, request, base));
  });
}
