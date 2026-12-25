// Signing in to the production build with Chromium's own virtual phone.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, type Browser, type BrowserContextOptions, type CDPSession, type Page } from "@playwright/test";

const base = Number(process.env.PW_PROD_PORT ?? 3117);
/** The desk of the server whose database never answers. */
export const DEAD = `http://desk.localhost:${base}`;
export const DESK = `http://desk.localhost:${base + 1}`;
/** The public site of the same server as DESK. */
export const SITE = `http://localhost:${base + 1}`;
const DATABASE = `http://127.0.0.1:${base - 1}`;

export async function sql(text: string): Promise<string> {
  const res = await fetch(`${DATABASE}/sql`, { method: "POST", body: text });
  const out = await res.text();
  if (!res.ok) throw new Error(out);
  return out;
}

/** `npm run admin:setup`, the way a person runs it. */
export async function setup(name: string): Promise<{ output: string; link: string }> {
  const child = spawn("npm", ["run", "--silent", "admin:setup"], {
    env: { ...process.env, SUPABASE_URL: DATABASE, SUPABASE_SERVICE_ROLE_KEY: process.env.PW_DESK_KEY, ADMIN_RP_ID: "desk.localhost", ADMIN_ORIGIN: DESK, NEXT_PUBLIC_SITE_URL: SITE, FORCE_COLOR: "0" },
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  child.stdin.end(`${name}\n`);
  expect(await new Promise((done) => child.on("close", done)), output).toBe(0);
  const code = /^\s+((?:[2-9A-Z]{4}-){4}[2-9A-Z]{4})$/m.exec(output)![1];
  return { output, link: `${DESK}/admin/join#${code}` };
}

export type Phone = { page: Page; cdp: CDPSession; authenticatorId: string };

/** A new phone: its own cookies, address and screen lock. */
export async function newPhone(browser: Browser, options: BrowserContextOptions = {}): Promise<Phone> {
  const address = `test-${randomUUID()}`;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": address }, ...options });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  return { page, cdp, authenticatorId };
}

export async function join({ page }: Phone, link: string) {
  await page.goto(link);
  await page.getByRole("button", { name: "加入這支手機" }).click();
  await expect(page.getByRole("status")).toContainText("這支手機加入了");
}
export async function signIn({ page }: Phone, path = "/admin") {
  await page.goto(`${DESK}${path}`);
  await page.getByRole("button", { name: "刷臉或按指紋登入" }).click();
}
/** Someone new with a phone that is signed in. */
export async function member(browser: Browser, options?: BrowserContextOptions, name = `測試${randomUUID().slice(0, 6)}`): Promise<Phone & { name: string }> {
  const phone = await newPhone(browser, options);
  await join(phone, (await setup(name)).link);
  await phone.page.getByRole("button", { name: "現在登入" }).click();
  await expect(phone.page.locator(".desk-who")).toContainText(name);
  return { ...phone, name };
}
/** Answers the dialog that asks who is holding the phone. */
export async function confirm({ page }: Pick<Phone, "page">) {
  await page.getByRole("dialog").getByRole("button", { name: "確認", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}
/** A request the page itself could make, with its cookies. */
export const ask = (page: Page, path: string, body?: unknown) =>
  page.evaluate(async ([url, data]) => {
    const res = await fetch(url as string, data === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    return { status: res.status, data: await res.json().catch(() => null) };
  }, [path, body] as const);
export const narrow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(0);
