import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ask, confirm, DEAD, DESK, join, member, narrow, newPhone, setup, signIn, sql } from "./desk";

const shots = process.env.PW_SHOTS ?? "test-results/prod";
const size = (page: { viewportSize(): { width: number } | null }) => page.viewportSize()!.width;
/** The person's rows in SQL: names are made up and unique per test. */
const phonesOf = (name: string) => `(select k.id from public.admin_passkeys k join public.admin_people p on p.id = k.person_id where p.name = '${name}')`;

test("from the setup command to two people with a phone each", async ({ browser, viewport }) => {
  const options = { viewport };
  const owner = await newPhone(browser, options);
  const name = `店主${randomUUID().slice(0, 4)}`;
  const { output, link } = await setup(name);
  expect(output).toContain("15 分鐘內有效，只能用一次");

  await owner.page.goto(link);
  // The code leaves the address bar.
  await expect(owner.page).toHaveURL(`${DESK}/admin/join`);
  await narrow(owner.page);
  await owner.page.screenshot({ path: `${shots}/join-${size(owner.page)}.png` });
  await owner.page.getByRole("button", { name: "加入這支手機" }).click();
  await expect(owner.page.getByRole("status")).toContainText(name);
  // Joining is not signing in.
  expect((await ask(owner.page, "/api/admin/access")).status).toBe(401);
  await owner.page.getByRole("button", { name: "現在登入" }).click();
  await expect(owner.page.locator(".desk-who")).toContainText(name);
  await narrow(owner.page);
  await owner.page.screenshot({ path: `${shots}/desk-${size(owner.page)}.png` });
  const cookie = (await owner.page.context().cookies()).find((c) => c.name === "__Host-hfd-admin")!;
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Strict", path: "/", domain: "desk.localhost" });

  await owner.page.getByRole("link", { name: "誰能登入", exact: true }).first().click();
  const helper = `助手${randomUUID().slice(0, 4)}`;
  await owner.page.getByLabel("名字").fill(helper);
  await owner.page.getByRole("button", { name: "產生加入代碼" }).click();
  // Signed in seconds ago, and asked again all the same.
  await expect(owner.page.getByRole("dialog")).toContainText("只算這一次");
  await narrow(owner.page);
  await owner.page.screenshot({ path: `${shots}/confirm-${size(owner.page)}.png` });
  await confirm(owner);
  const invitation = owner.page.getByRole("region", { name: "加入代碼" });
  await expect(invitation.getByRole("img")).toBeVisible();
  const code = await invitation.locator("strong").innerText();
  await narrow(owner.page);
  await invitation.screenshot({ path: `${shots}/invite-${size(owner.page)}.png` });

  const second = await newPhone(browser, { ...options, userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel) AppleWebKit/537.36 Chrome/150 Mobile Safari/537.36" });
  await second.page.goto(`${DESK}/admin/join`);
  await second.page.getByLabel("輸入代碼").fill(code.toLowerCase());
  await second.page.getByRole("button", { name: "加入這支手機" }).click();
  await second.page.getByRole("button", { name: "現在登入" }).click();
  await expect(second.page.locator(".desk-who")).toContainText(helper);

  // The first person sees the new phone, signs it out and turns it off.
  await owner.page.reload();
  await expect(owner.page.getByRole("alert").filter({ hasText: "手機" })).toContainText("Android 手機");
  await narrow(owner.page);
  await owner.page.screenshot({ path: `${shots}/access-${size(owner.page)}.png`, fullPage: true });
  const plate = owner.page.getByRole("region", { name: helper });
  await plate.getByRole("button", { name: "登出這支手機" }).click();
  await expect(owner.page.getByRole("status")).toContainText("已經登出");
  expect((await ask(second.page, "/api/admin/access")).status).toBe(401);
  await signIn(second);
  await expect(second.page.locator(".desk-who")).toContainText(helper);
  await plate.getByRole("button", { name: "停用" }).click();
  await plate.getByRole("button", { name: "確定停用" }).click();
  await confirm(owner);
  await expect(owner.page.getByRole("status")).toContainText("已經停用");
  expect((await ask(second.page, "/api/admin/access")).status).toBe(401);
  await signIn(second);
  await expect(second.page.locator(".signin-problem")).toContainText("可能已被停用");
  await narrow(second.page);
  await second.page.screenshot({ path: `${shots}/refused-${size(second.page)}.png` });
});

test("a change to the list asks every time, and cancelling changes nothing", async ({ browser, viewport }) => {
  const { page, name, cdp, authenticatorId } = await member(browser, { viewport });
  await page.goto(`${DESK}/admin/access`);
  await page.getByRole("button", { name: "產生備用代碼" }).click();
  const box = page.getByRole("dialog");
  await expect(box).toBeVisible();
  await page.screenshot({ path: `${shots}/fresh-${size(page)}.png` });
  await box.getByRole("button", { name: "取消" }).click();
  await expect(page.locator(".jadmin-problem")).toContainText("沒有確認是本人");
  // The phone is there, but not the face.
  await page.getByRole("button", { name: "產生備用代碼" }).click();
  await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
  await box.getByRole("button", { name: "確認", exact: true }).click();
  await expect(box.getByRole("alert")).toContainText("沒有完成");
  await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: true });
  await box.getByRole("button", { name: "確認", exact: true }).click();
  const sheet = page.getByRole("region", { name: "備用代碼" });
  await expect(sheet.getByRole("listitem")).toHaveCount(8);
  await narrow(page);
  await sheet.screenshot({ path: `${shots}/recovery-${size(page)}.png` });
  const [first, next] = await sheet.getByRole("listitem").allInnerTexts();

  // All phones lost: one printed code, one new phone. Then that code is spent.
  const spare = await newPhone(browser, { viewport });
  await join(spare, `${DESK}/admin/join#${first}`);
  await spare.page.getByRole("button", { name: "現在登入" }).click();
  await expect(spare.page.locator(".desk-who")).toContainText(name);
  const thief = await newPhone(browser, { viewport });
  await thief.page.goto(`${DESK}/admin/join#${first}`);
  await thief.page.getByRole("button", { name: "加入這支手機" }).click();
  await expect(thief.page.locator(".signin-problem")).toContainText("代碼不對、已經用過，或過期了");
  // Turning off the phone the sheet was made on ends the sheet.
  await spare.page.goto(`${DESK}/admin/access`);
  await expect(spare.page.getByText("舊手機如果不見了")).toBeVisible();
  const old = spare.page.getByRole("region", { name }).locator(".access-phone:not([data-here])");
  await old.getByRole("button", { name: "停用" }).click();
  await old.getByRole("button", { name: "確定停用" }).click();
  await confirm(spare);
  await expect(spare.page.getByText("你還沒有備用代碼")).toBeVisible();
  const late = await newPhone(browser, { viewport });
  await late.page.goto(`${DESK}/admin/join#${next}`);
  await late.page.getByRole("button", { name: "加入這支手機" }).click();
  await expect(late.page.locator(".signin-problem")).toBeVisible();
});

test("signing a phone out counts the last five minutes, and asks after them", async ({ browser, viewport }) => {
  const phone = await member(browser, { viewport });
  const { page, name } = phone;
  await page.goto(`${DESK}/admin/access`);
  await sql(`update public.admin_sessions set fresh_at = now() - interval '6 minutes' where passkey_id in ${phonesOf(name)}`);
  await page.getByRole("region", { name }).getByRole("button", { name: "登出這支手機" }).click();
  await expect(page.getByRole("dialog")).toContainText("這個動作比較重要");
  await confirm(phone);
  await expect(page.getByRole("button", { name: "刷臉或按指紋登入" })).toBeVisible();
});

test("another origin, a second use, a stolen answer and an old session all fail", async ({ browser, viewport }) => {
  const phone = await member(browser, { viewport });
  const { page, name } = phone;
  // The same passkey also works on the other port, so only the origin check stands between them.
  const begin = () => page.context().request.post(`${DESK}/api/admin/session`, { headers: { origin: DESK }, data: { action: "begin" } });
  const finish = (answer: unknown) => page.context().request.post(`${DESK}/api/admin/session`, { headers: { origin: DESK }, data: { action: "finish", answer } });
  const answerOn = async (origin: string) => {
    const { options } = await (await begin()).json();
    if (!page.url().startsWith(origin)) await page.goto(`${origin}/admin`);
    return page.evaluate(async (options) => {
      const bytes = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
      const text = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
      const got = (await navigator.credentials.get({ publicKey: { challenge: bytes(options.challenge), rpId: options.rpId, userVerification: "required" } })) as PublicKeyCredential;
      const r = got.response as AuthenticatorAssertionResponse;
      return { id: got.id, rawId: got.id, type: got.type, clientExtensionResults: {}, response: { clientDataJSON: text(r.clientDataJSON), authenticatorData: text(r.authenticatorData), signature: text(r.signature), userHandle: text(r.userHandle) } };
    }, options);
  };
  expect((await finish(await answerOn(DEAD))).status()).toBe(401);
  const good = await answerOn(DESK);
  expect((await finish(good)).status()).toBe(200);
  expect((await finish(good)).status()).toBe(401);
  // Taken to another browser, an unused answer is worth nothing.
  const unused = await answerOn(DESK);
  const thief = await newPhone(browser);
  expect((await thief.page.context().request.post(`${DESK}/api/admin/session`, { headers: { origin: DESK }, data: { action: "finish", answer: unused } })).status()).toBe(401);
  // A page elsewhere cannot use the cookie.
  for (const origin of [DEAD, "https://evil.example", "null"])
    expect((await page.context().request.post(`${DESK}/api/admin/access`, { headers: { origin }, data: { action: "recovery" } })).status(), origin).toBe(403);

  await page.goto(`${DESK}/admin/access`);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await sql(`update public.admin_sessions set idle_expires_at = now() - interval '1 second' where passkey_id in ${phonesOf(name)}`);
  expect((await ask(page, "/api/admin/access")).status).toBe(401);
  await page.reload();
  await expect(page.getByRole("button", { name: "刷臉或按指紋登入" })).toBeVisible();
});

test("wrong codes run out, and the message is the same for every wrong code", async ({ browser, viewport }) => {
  const { page } = await newPhone(browser, { viewport });
  const { link } = await setup(`測試${randomUUID().slice(0, 6)}`);
  const used = await newPhone(browser);
  await join(used, link);
  const latecomer = `測試${randomUUID().slice(0, 6)}`;
  const old = await setup(latecomer);
  await sql(`update public.admin_codes set expires_at = now() - interval '1 second' where person_id = (select id from public.admin_people where name = '${latecomer}')`);
  const seen = new Set<string>();
  for (const url of [link, `${DESK}/admin/join#2222-2222-2222-2222-2222`, `${DESK}/admin/join#x`, old.link]) {
    await page.goto("about:blank");
    await page.goto(url);
    await page.getByRole("button", { name: "加入這支手機" }).click();
    seen.add(await page.locator(".signin-problem").innerText());
  }
  expect(seen.size).toBe(1);
  const statuses = [];
  for (let i = 0; i < 8; i++) statuses.push((await ask(page, "/api/admin/enrol", { action: "begin", code: "2222" })).status);
  expect(statuses.at(-1)).toBe(429);
  await page.getByRole("button", { name: "加入這支手機" }).click();
  await expect(page.locator(".signin-problem")).toContainText("15 分鐘");
});

test("says what to do without a passkey, inside LINE, and when the database is away", async ({ browser, viewport }) => {
  const { page } = await newPhone(browser, { viewport });
  await page.goto(`${DESK}/admin`);
  await expect(page.getByRole("button", { name: "刷臉或按指紋登入" })).toBeVisible();
  await narrow(page);
  await page.screenshot({ path: `${shots}/signin-${size(page)}.png` });

  const line = await newPhone(browser, { viewport, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/26.1.0" });
  await line.page.goto(`${DESK}/admin/join#2222-2222-2222-2222-2222`);
  await expect(line.page.getByRole("link", { name: "用瀏覽器打開" })).toHaveAttribute("href", `${DESK}/admin/join?openExternalBrowser=1#2222-2222-2222-2222-2222`);
  await expect(line.page.getByRole("button", { name: "加入這支手機" })).toHaveCount(0);
  await narrow(line.page);
  await line.page.screenshot({ path: `${shots}/line-${size(line.page)}.png` });

  await page.goto(`${DEAD}/admin`);
  await page.getByRole("button", { name: "刷臉或按指紋登入" }).click();
  await expect(page.locator(".signin-problem")).toContainText("連不上後台");
});
