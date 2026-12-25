// Nothing a customer typed may leave the owner's pages. A production server runs on
// a stand-in database that holds clearly marked, made-up customers. The test then
// looks for the marks in every public page, answer, header, log line and cache file.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { createServer as createProbe, type AddressInfo } from "node:net";
import { expect, test, type APIResponse } from "@playwright/test";
import { BOOKING_CONSENT_VERSION, bookingDays } from "../../src/lib/booking";
import { memoryBookingStore, resetMemoryBookings } from "../../src/lib/booking/store";
import { newBookingToken } from "../../src/lib/booking/token";

const MARK = { name: "Zqname", phone: "0900471823", model: "Zqbike", note: "Zqnote", plate: "ZQP-4718" };
const MARKS = new RegExp([...Object.values(MARK), "900471823", "900-471-823", "ZQP4718"].join("|"), "i");
const secret = () => randomBytes(32).toString("hex");
const freePort = () => new Promise<number>((resolve) => {
  const probe = createProbe().listen(0, "127.0.0.1", () => {
    const { port } = probe.address() as AddressInfo;
    probe.close(() => resolve(port));
  });
});

/** The part of PostgREST the site calls. Bookings are real; every other table is empty. */
function standInDatabase(state: { broken: boolean }): Server {
  const store = memoryBookingStore();
  const rpc: Record<string, (a: Record<string, never>) => Promise<unknown>> = {
    booking_create: (a) => store.create({
      tokenHash: a.p_token_hash, date: a.p_date, time: a.p_time, serviceId: a.p_service_id, brandId: a.p_brand_id, model: a.p_model,
      note: a.p_note, name: a.p_name, phone: a.p_phone, consentVersion: a.p_consent_version,
    }, a.p_capacity),
    booking_load: (a) => store.load(a.p_from, a.p_to),
    booking_view: (a) => store.view(a.p_token_hash),
    booking_cancel: (a) => store.cancel(a.p_token_hash),
    booking_admin_list: () => store.list(),
  };
  return createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const reply = (status: number, body: unknown) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const name = /\/rpc\/(\w+)/.exec(request.url ?? "")?.[1];
    // What a real database does when a rule fails: it repeats the row in its message.
    if (name && state.broken) return reply(400, { code: "23514", message: `Failing row contains (${Object.values(MARK).join(", ")})`, details: MARK.phone, hint: MARK.name });
    if (name) return rpc[name] ? reply(200, await rpc[name](JSON.parse(text || "{}"))) : reply(404, { code: "PGRST202", message: name });
    if (String(request.headers.accept).includes("pgrst.object")) return reply(406, { code: "PGRST116", message: "", details: "0 rows" });
    return reply(request.method === "GET" ? 200 : 201, []);
  });
}

test("no name, phone, bike, note or plate of a customer appears anywhere public", async ({ browser, playwright }, info) => {
  test.skip(info.project.name !== "1440", "the width makes no difference here");
  test.setTimeout(180_000);
  resetMemoryBookings();
  const state = { broken: false };
  const database = standInDatabase(state);
  await new Promise<void>((done) => database.listen(0, "127.0.0.1", done));
  const base = `http://localhost:${await freePort()}`;
  const desk = base.replace("localhost", "desk.localhost"); // the desk opens on its own host only
  let log = "";
  const server: ChildProcess = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", new URL(base).port], {
    env: {
      ...process.env, NODE_ENV: "production", BOOKING_ONLINE_ENABLED: "true", BOOKING_NOTICE_APPROVED: BOOKING_CONSENT_VERSION,
      SUPABASE_URL: `http://127.0.0.1:${(database.address() as AddressInfo).port}`, SUPABASE_SERVICE_ROLE_KEY: secret(), ADMIN_RP_ID: "desk.localhost", ADMIN_ORIGIN: desk, NEXT_PUBLIC_SITE_URL: base,
      LINE_CHANNEL_ACCESS_TOKEN: "", LINE_CHANNEL_SECRET: "", LINE_OWNER_USER_IDS: "", GOOGLE_PLACES_API_KEY: "", GOOGLE_PLACES_ID: "",
    },
  });
  for (const stream of [server.stdout, server.stderr]) stream?.on("data", (chunk) => (log += chunk));
  const request = await playwright.request.newContext({ baseURL: base, extraHTTPHeaders: { origin: base } });
  const context = await browser.newContext({ baseURL: base });
  const clean = async (what: string, answer: APIResponse) => {
    const seen = JSON.stringify(answer.headersArray()) + (await answer.text());
    expect(MARKS.exec(seen)?.[0], what).toBeUndefined();
    return seen;
  };

  try {
    await expect.poll(() => request.get("/robots.txt").then((r) => r.status(), () => 0), { timeout: 30_000 }).toBe(200);
    const day = bookingDays(new Date())[2];
    await memoryBookingStore().create({
      tokenHash: secret(), date: day.isoDate, time: "11:00", serviceId: "maintenance", brandId: "sym", model: MARK.plate, note: MARK.plate,
      name: MARK.name, phone: MARK.phone, consentVersion: "test",
    });

    // 1. A customer books in the browser. The marks leave it once, in the booking itself.
    const page = await context.newPage();
    const sent: string[] = [];
    page.on("request", (r) => sent.push(`${r.method()} ${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ""}`));
    page.on("console", (m) => sent.push(`console ${m.text()}`));
    await page.goto("/");
    await page.getByRole("main").locator('a[href^="/booking"]:visible').first().click();
    await expect(page).toHaveURL(/\/booking/);
    await page.getByLabel("希望日期").selectOption(day.isoDate);
    await page.getByRole("radio", { name: "10:00" }).check();
    await page.getByLabel("服務項目").selectOption("maintenance");
    await page.getByLabel("品牌").selectOption({ label: "三陽" });
    await page.getByLabel("車型年份").fill(MARK.model);
    await page.getByLabel("症狀或備註（選填）").fill(`${MARK.note} ${MARK.plate}`);
    await page.getByLabel("稱呼").fill(MARK.name);
    await page.getByLabel("聯絡電話").fill(MARK.phone);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "送出預約需求" }).click();
    await expect(page.getByRole("heading", { name: "已收到，待門市確認" })).toBeVisible();
    const link = await page.getByRole("link", { name: "查看、改期或取消" }).getAttribute("href");
    await page.goto("/"); // a full load, so the next page starts empty
    await page.goto(link!);
    await expect(page.getByRole("main").getByRole("status")).toContainText("編號 HFD-");
    expect(await page.content()).not.toMatch(MARKS);
    expect(JSON.stringify([await context.cookies(), await page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }])])).not.toMatch(MARKS);
    const carrying = sent.filter((line) => MARKS.test(line));
    expect(carrying).toHaveLength(1);
    expect(carrying[0]).toContain(`POST ${base}/api/booking `);
    const stored = (await memoryBookingStore().list()).bookings;
    expect(stored).toHaveLength(2);
    expect(stored.find((b) => b.time === "10:00")).toMatchObject({ name: MARK.name, phone: MARK.phone, model: MARK.model });
    expect(stored.find((b) => b.time === "10:00")!.note).not.toContain(MARK.plate); // plates are masked before storing

    // 2. Every page the sitemap or another page links to, and every address outside it.
    const queue = new Set([
      "/", "/sitemap.xml", "/robots.txt", "/llms.txt", "/booking/status", "/post/app.webmanifest", "/admin", "/admin/bookings", "/admin/journal", "/admin/vehicles",
      "/admin/quote", "/admin/manuals", "/admin/marketing", "/admin/launch", "/api/admin/bookings", "/api/admin/journal", "/api/admin/vehicles", "/api/admin/launch",
      "/api/admin/marketing", "/api/admin/manuals", "/api/admin/materials", "/api/admin/quote", "/api/booking", "/api/booking/manage", "/api/local-stock", "/api/check",
      "/api/care/calendar", "/api/cron/sync", "/api/cron/manual-sources", "/api/demo/shop", "/api/demo/line", "/no-such-page",
    ]);
    const seen = new Set<string>();
    while (queue.size > seen.size) {
      const next = [...queue].filter((path) => !seen.has(path)).slice(0, 6);
      await Promise.all(next.map(async (path) => {
        seen.add(path);
        const answer = await request.get(/^\/(api\/)?(admin|post)/.test(path) ? desk + path : path);
        const body = await clean(path, answer);
        if (/html|xml/.test(answer.headers()["content-type"] ?? ""))
          for (const [, href] of body.matchAll(/(?:href="|<loc>(?:https?:\/\/[^/<]+)?)(\/?[^"<#?]*)/g))
            if (/^\/(?!\/|_next|assets|api)[\w\-/%.]*$/.test(href) && !/\.\w{2,5}$/.test(href)) queue.add(href);
      }));
    }
    expect(seen.size).toBeGreaterThan(45);
    for (const path of ["/", "/booking", "/booking/status"]) await clean(`${path} (navigation data)`, await request.get(path, { headers: { rsc: "1" } }));
    for (const path of ["/api/admin/bookings", "/api/admin/bookings/search", "/api/admin/bookings/export", "/api/admin/bookings/erase", "/api/admin/bookings/correct"]) {
      const answer = await request.post(desk + path, { headers: { origin: desk }, data: { q: MARK.name.slice(0, 2), id: stored[0].id, visits: 2, customer: { name: MARK.name, phone: MARK.phone } } });
      expect(answer.status(), path).toBe(401);
      await clean(path, answer);
    }

    // 3. The pages that depend on bookings are never kept by a cache on the way.
    for (const answer of [await request.get("/booking"), await request.post("/api/booking/manage", { data: { token: link!.split("#")[1], action: "view" } })]) {
      expect(answer.ok()).toBe(true);
      expect(answer.headers()["cache-control"]).toMatch(/no-store/);
      await clean(answer.url(), answer);
    }

    // 4. A database that repeats a customer's row in its error.
    state.broken = true;
    const body = { serviceId: "maintenance", brandId: "sym", ...MARK, date: day.isoDate, time: "14:30", consent: true, token: newBookingToken() };
    const failures = [await request.post("/api/booking", { data: body }), await request.post("/api/booking", { data: { ...body, phone: "x", name: "" } }),
      await request.post("/api/booking", { headers: { "content-type": "application/json" }, data: `{"name":"${MARK.name}` }),
      await request.post("/api/booking/manage", { data: { token: body.token, action: "view", name: MARK.name } }), await request.get("/booking")];
    expect(failures.map((f) => f.status())).toEqual([503, 400, 400, 503, 200]);
    for (const failure of failures) await clean(`broken database: ${failure.url()}`, failure);

    // 5. What the server wrote down.
    expect(log).toContain("booking create failed"); // so the log was really read
    expect(MARKS.exec(log)?.[0]).toBeUndefined();
    const kept = [".next/server", ".next/cache/fetch-cache", ".next/cache/images"].filter((path) => existsSync(path));
    const found = (pattern: string) => { try { return execFileSync("grep", ["-rlaiE", pattern, ...kept], { encoding: "utf8" }); } catch { return ""; } };
    expect(found("Zqname|900471823|Zqbike|Zqnote|ZQP-?4718")).toBe("");
    expect(found("預約進廠")).not.toBe(""); // and the search itself works
  } finally {
    await context.close();
    await request.dispose();
    server.kill();
    database.close();
    database.closeAllConnections();
  }
});
