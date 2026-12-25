import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as adminList, POST as adminAct } from "@/app/api/admin/bookings/route";
import { POST as create } from "@/app/api/booking/route";
import { POST as manage } from "@/app/api/booking/manage/route";
import { POST as adminCorrect } from "@/app/api/admin/bookings/correct/route";
import { POST as adminErase } from "@/app/api/admin/bookings/erase/route";
import { POST as adminExport } from "@/app/api/admin/bookings/export/route";
import { POST as adminSearch } from "@/app/api/admin/bookings/search/route";
import { BOOKING_CONSENT_VERSION, bookingDays } from "@/lib/booking";
import { memoryBookingStore, resetMemoryBookings } from "@/lib/booking/store";
import { newBookingToken } from "@/lib/booking/token";
import { resetMemoryJournalStore } from "@/lib/journal/store";
import { handleLineWebhook } from "@/lib/line/webhook";
import { audit } from "@/lib/admin/tables";
import { resetMemoryTables } from "@/lib/store/table";
import { adminHeaders } from "../fixtures/admin";

const secret = () => randomBytes(32).toString("hex");
const CHANNEL = secret();
const OWNER = `U${randomBytes(16).toString("hex")}`;
const OTHER = `U${randomBytes(16).toString("hex")}`;
const [, dayA, dayB] = bookingDays(new Date());

let line: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
let logs: string[];

beforeEach(() => {
  resetMemoryBookings();
  resetMemoryTables();
  resetMemoryJournalStore();
  const env = {
    SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "", BOOKING_ONLINE_ENABLED: "true", BOOKING_NOTICE_APPROVED: BOOKING_CONSENT_VERSION,
    LINE_CHANNEL_SECRET: CHANNEL, LINE_CHANNEL_ACCESS_TOKEN: secret(),
    LINE_OWNER_USER_IDS: OWNER, NEXT_PUBLIC_SITE_URL: "https://haofada.test",
  };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  line = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", line);
  logs = [];
  for (const level of ["log", "info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...args) => void logs.push(args.join(" ")));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const request = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${path}`, {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", host: "localhost", "x-forwarded-for": randomUUID(), ...headers },
  });
const form = (patch: Record<string, unknown> = {}) => ({
  token: newBookingToken(), serviceId: "maintenance", brandId: "sym", model: "MODEL-MARK", note: "NOTE-MARK", name: "NAME-MARK",
  phone: "0900000000", date: dayA.isoDate, time: "10:00", consent: true, ...patch,
});
const admin = async (body: unknown) => adminAct(request("/api/admin/bookings", body, await adminHeaders()));
const list = async () => (await adminList(new Request("http://localhost/api/admin/bookings", { headers: await adminHeaders() }))).json();
const send = async (patch?: Record<string, unknown>) => {
  const body = form(patch);
  const response = await create(request("/api/booking", body));
  return { token: body.token, response, data: await response.json() };
};
const act = async (token: string, body: Record<string, unknown>) => {
  const response = await manage(request("/api/booking/manage", { token, ...body }));
  return { status: response.status, data: await response.json() };
};
const pushes = () => line.mock.calls.filter(([url]) => url.endsWith("/message/push")).map(([, init]) => JSON.parse(String(init.body)));

const postback = (userId: string, data: string) => {
  const body = JSON.stringify({ events: [{ type: "postback", webhookEventId: randomUUID(), replyToken: "r", source: { type: "user", userId }, postback: { data } }] });
  return handleLineWebhook(
    new Request("http://localhost/api/line/webhook", { method: "POST", body, headers: { "x-line-signature": createHmac("sha256", CHANNEL).update(body).digest("base64") } }),
    { transport: line },
  );
};
const lastReply = () => JSON.stringify(JSON.parse(String(line.mock.calls.filter(([url]) => url.endsWith("/message/reply")).at(-1)![1].body)).messages);
const buttons = (push: unknown) => Array.from(JSON.stringify(push).matchAll(/"data":"([^"]+)"/g), (m) => m[1]);

describe("POST /api/booking", () => {
  it("answers only after storing, and echoes no contact details", async () => {
    const { response, data } = await send();
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(data).toMatchObject({ ok: true, booking: { status: "pending", date: dayA.isoDate, time: "10:00", rev: 1 } });
    expect(JSON.stringify(data)).not.toMatch(/MARK|0900/);
    expect((await list()).bookings).toHaveLength(1);
  });

  it("never reports success when closed, without a database, or when the write fails", async () => {
    vi.stubEnv("BOOKING_ONLINE_ENABLED", "");
    expect((await send()).response.status).toBe(503);
    vi.stubEnv("BOOKING_ONLINE_ENABLED", "true");
    vi.stubEnv("NODE_ENV", "production");
    expect((await send()).response.status).toBe(503);
    vi.stubEnv("NODE_ENV", "test");
    vi.spyOn(memoryBookingStore(), "create").mockRejectedValue(new Error("NAME-MARK"));
    const failed = await send();
    expect(failed.response.status).toBe(503);
    expect(failed.data).toEqual({ ok: false, error: "unavailable" });
    expect(logs.join()).not.toMatch(/MARK|0900/);
    expect(line).not.toHaveBeenCalled();
  });

  it("stores and announces a repeated form once", async () => {
    const token = newBookingToken();
    const [a, b] = await Promise.all([send({ token }), send({ token })]);
    expect([a.response.status, b.response.status].sort()).toEqual([200, 201]);
    expect(a.data.booking.ref).toBe(b.data.booking.ref);
    expect(pushes()).toHaveLength(1);
  });

  it("rejects full slots, bad fields, bad tokens, huge bodies and other sites", async () => {
    await send();
    expect((await send()).response.status).toBe(201);
    expect(await send()).toMatchObject({ response: { status: 409 }, data: { error: "slot_full" } });
    expect((await send({ consent: false })).data.fieldErrors).toHaveProperty("consent");
    expect((await send({ token: "short" })).response.status).toBe(400);
    expect((await create(request("/api/booking", form({ note: "x".repeat(9000) })))).status).toBe(400);
    expect((await create(request("/api/booking", form(), { origin: "https://elsewhere.test" }))).status).toBe(403);
  });

  it("slows down one address", async () => {
    const same = { "x-forwarded-for": randomUUID() };
    const statuses = [];
    for (let i = 0; i < 12; i++) statuses.push((await create(request("/api/booking", form({ consent: false }), same))).status);
    expect(statuses[0]).toBe(400);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("LINE notice", () => {
  it("carries the slot and buttons but nothing the customer typed", async () => {
    await send();
    const [push] = pushes();
    expect(push.to).toBe(OWNER);
    const text = JSON.stringify(push);
    expect(text).toContain("10:00");
    expect(text).toContain("機車保養");
    expect(text).not.toMatch(/MARK|0900/);
    expect(buttons(push)).toHaveLength(2);
    expect((await list()).bookings[0].notified).toBe(true);
  });

  it.each([
    ["an error status", async () => new Response("{}", { status: 500 })],
    ["a network failure", async () => { throw new Error("NAME-MARK"); }],
  ])("keeps the booking and flags it after %s, then clears the flag on resend", async (_name, outcome) => {
    line.mockImplementation(outcome);
    const { response } = await send();
    expect(response.status).toBe(201);
    const [b] = (await list()).bookings;
    expect(b.notified).toBe(false);
    expect(logs.join()).not.toMatch(/MARK|0900/);
    expect(await (await admin({ action: "notify", id: b.id, rev: b.rev })).json()).toMatchObject({ notified: false });
    line.mockImplementation(async () => new Response("{}"));
    expect(await (await admin({ action: "notify", id: b.id, rev: b.rev })).json()).toMatchObject({ notified: true });
    expect((await list()).bookings[0].notified).toBe(true);
  });
});

describe("LINE postback", () => {
  it("only works for the shop's accounts", async () => {
    const { token } = await send();
    const [confirm] = buttons(pushes()[0]);
    await postback(OTHER, confirm);
    expect(lastReply()).toContain("僅限店家");
    expect((await act(token, { action: "view" })).data.booking.status).toBe("pending");
  });

  it("confirms once, reports repeats, and refuses a button from before a change", async () => {
    const { token } = await send();
    const [confirm, change] = buttons(pushes()[0]);
    await postback(OWNER, confirm);
    expect(lastReply()).toContain("已確認");
    expect((await act(token, { action: "view" })).data.booking.status).toBe("confirmed");
    await postback(OWNER, confirm);
    expect(lastReply()).toContain("先前已處理");
    await act(token, { action: "reschedule", rev: 1, date: dayB.isoDate, time: "11:00" });
    await postback(OWNER, confirm);
    expect(lastReply()).toContain("舊的按鈕");
    await postback(OWNER, change);
    expect((await act(token, { action: "view" })).data.booking.status).toBe("pending");
    await postback(OWNER, buttons(pushes()[1])[1]);
    expect((await act(token, { action: "view" })).data.booking.status).toBe("reschedule_requested");
  });

  it("says so when the change could not be saved, and survives malformed data", async () => {
    await send();
    const spy = vi.spyOn(memoryBookingStore(), "act").mockRejectedValue(new Error("down"));
    await postback(OWNER, buttons(pushes()[0])[0]);
    expect(lastReply()).toContain("沒有完成");
    spy.mockRestore();
    await postback(OWNER, "action=booking_confirm&id=nope&rev=x");
    expect(lastReply()).toContain("找不到");
  });
});

describe("customer link", () => {
  it("answers wrong, malformed and expired tokens identically", async () => {
    const { token } = await send();
    const row = [...globalThis.__hfdBookings!.values()][0];
    row.date = "2020-01-07";
    const answers = [await act(newBookingToken(), { action: "view" }), await act("x", { action: "view" }), await act(token, { action: "view" }), await act(token, { action: "cancel" })];
    for (const answer of answers) expect(answer).toEqual({ status: 404, data: { ok: false, error: "not_found" } });
  });

  it("shows only the status once cancelled", async () => {
    const { token } = await send();
    expect((await act(token, { action: "cancel" })).status).toBe(200);
    expect((await act(token, { action: "view" })).data).toEqual({ ok: true, booking: { status: "cancelled" }, canChange: false, days: [] });
    expect((await list()).bookings[0].status).toBe("cancelled");
    expect(pushes()).toHaveLength(2);
    expect(buttons(pushes()[1])).toEqual([]);
  });

  it("offers open times and refuses closed, taken or unchanged ones", async () => {
    await send({ time: "11:00" });
    await send({ time: "11:00" });
    const { token } = await send();
    const view = (await act(token, { action: "view" })).data;
    expect(view.canChange).toBe(true);
    expect(view.days.find((d: { isoDate: string }) => d.isoDate === dayA.isoDate).full).toEqual(["11:00"]);
    const move = async (date: string, time: string) => act(token, { action: "reschedule", rev: 1, date, time });
    expect((await move("2020-01-07", "10:00")).status).toBe(400);
    expect((await move(dayA.isoDate, "11:00")).data.error).toBe("slot_full");
    expect((await move(dayA.isoDate, "10:00")).data.error).toBe("same_slot");
    expect((await move(dayB.isoDate, "10:00")).data.booking).toMatchObject({ rev: 2, status: "pending" });
  });

  it("still allows viewing and cancelling after the shop stops taking requests", async () => {
    const { token } = await send();
    vi.stubEnv("BOOKING_ONLINE_ENABLED", "");
    expect((await act(token, { action: "view" })).data).toMatchObject({ ok: true, days: [] });
    expect((await act(token, { action: "reschedule", rev: 1, date: dayB.isoDate, time: "10:00" })).status).toBe(503);
    expect((await act(token, { action: "cancel" })).status).toBe(200);
  });
});

describe("owner API", () => {
  it("is closed to visitors and cross-site writes", async () => {
    expect((await adminList(new Request("http://localhost/api/admin/bookings"))).status).toBe(401);
    expect((await adminAct(request("/api/admin/bookings", { action: "confirm" }))).status).toBe(401);
    vi.stubEnv("NODE_ENV", "production");
    expect((await adminList(new Request("http://localhost/api/admin/bookings"))).status).toBe(503);
  });

  it("shows contact details, and applies the same actions as LINE", async () => {
    const { token } = await send();
    const data = await list();
    expect(data.bookings[0]).toMatchObject({ name: "NAME-MARK", phone: "0900000000" });
    const { id } = data.bookings[0];
    expect((await admin({ action: "confirm", id, rev: 1 })).status).toBe(200);
    expect((await act(token, { action: "view" })).data.booking.status).toBe("confirmed");
    expect((await admin({ action: "confirm", id, rev: 9 })).status).toBe(409);
    expect((await admin({ action: "constructor", id, rev: 1 })).status).toBe(400);
    expect((await admin({ action: "confirm", id: "nope", rev: 1 })).status).toBe(400);
  });
});

describe("customer records", () => {
  const search = async (q: unknown, h?: Record<string, string>, all = "") => adminSearch(request(`/api/admin/bookings/search${all}`, { q }, h ?? (await adminHeaders())));
  const customer = async (run: typeof adminExport, body: unknown, h?: Record<string, string>) => run(request("/api/admin/bookings/x", body, h ?? (await adminHeaders())));

  it("answers nobody but the shop", async () => {
    await send();
    const [{ id }] = (await list()).bookings;
    for (const answer of [await search("NAME", {}), await customer(adminExport, { id }, {}), await customer(adminErase, { id, visits: 1 }, {})]) {
      expect(answer.status).toBe(401);
      expect(await answer.text()).not.toMatch(/MARK|0900/);
    }
    expect((await list()).bookings).toHaveLength(1);
  });

  it("finds, copies and erases one customer, and is never cached", async () => {
    const { token } = await send();
    await send({ name: "OTHER", phone: "0900000009" });
    const found = await search("name-mark 0900-000-000");
    expect(found.headers.get("cache-control")).toBe("private, no-store");
    const { customers } = await found.json();
    expect(customers).toHaveLength(1);
    const [{ id }] = customers[0];

    const copy = await (await customer(adminExport, { id })).json();
    for (const part of ["NAME-MARK", "0900000000", "MODEL-MARK", "NOTE-MARK", dayA.isoDate.slice(0, 4), BOOKING_CONSENT_VERSION]) expect(copy.text).toContain(part);
    expect(copy.text).not.toContain("OTHER");
    expect(copy.filename).toMatch(/^HFD-[0-9A-F]{6}\.txt$/);

    expect((await customer(adminErase, { id, visits: 5 })).status).toBe(409);
    expect((await customer(adminErase, { id })).status).toBe(404);
    expect(await (await customer(adminErase, { id, visits: 1 })).json()).toEqual({ ok: true, erased: 1 });
    expect((await customer(adminExport, { id })).status).toBe(404);
    expect((await act(token, { action: "view" })).status).toBe(404);
    expect((await (await search("name-mark")).json()).customers).toEqual([]);
    expect((await (await search("other")).json()).customers).toHaveLength(1);
    expect(logs.join()).not.toMatch(/MARK|0900/);
  });

  it("refuses a copy, an erasure and a long list without a fresh passkey check", async () => {
    for (let n = 1; n <= 6; n++) await send({ phone: `090000000${n}`, time: ["10:00", "11:00", "13:30"][n % 3] });
    const stale = await adminHeaders({ fresh: false });
    const [{ id }] = (await list()).bookings;
    for (const answer of [await customer(adminExport, { id }, stale), await customer(adminErase, { id, visits: 1 }, stale), await search("mark", stale, "?all")]) {
      expect(answer.status).toBe(403);
      const text = await answer.text();
      expect(JSON.parse(text).code).toBe("fresh_passkey");
      expect(text).not.toMatch(/MARK|0900/);
    }
    expect((await list()).bookings).toHaveLength(6);
    // Everyday use does not ask again: a few customers open, many answer only with their number.
    const many = await (await search("mark", stale)).text();
    expect(JSON.parse(many)).toEqual({ customers: [], count: 6, more: false, held: true });
    expect((await (await search("0900000003", stale)).json()).customers).toHaveLength(1);
    expect((await (await search("mark", undefined, "?all")).json()).customers).toHaveLength(6);
  });

  it("writes down who copied, listed or erased, with internal ids only", async () => {
    await send();
    const [{ id }] = (await list()).bookings;
    await search("name-mark", undefined, "?all");
    await customer(adminExport, { id });
    await customer(adminErase, { id, visits: 1 });
    const lines = (await audit.find({})).filter((l) => l.event.startsWith("customers."));
    expect(lines.map((l) => [l.event, l.about])).toEqual([["customers.list", null], ["customers.export", id], ["customers.erase", id]]);
    expect(JSON.stringify(lines)).not.toMatch(/MARK|0900/);
  });

  it("corrects a customer or one visit, by the rules of the booking form", async () => {
    await send();
    await send({ time: "11:00" });
    await send({ time: "13:30", name: "OTHER-MARK", phone: "0900000009" });
    const { bookings } = await list();
    const { id } = bookings.find((b: { time: string }) => b.time === "10:00");
    const correct = (body: object, h?: Record<string, string>) => customer(adminCorrect, { id, visits: 2, ...body }, h);
    const now = async () => (await list()).bookings.find((b: { id: string }) => b.id === id);
    const to = { name: "NEW-MARK", phone: "0900-000-007" };

    for (const [answer, status] of [[await correct({ customer: to }, {}), 401], [await correct({ customer: to }, await adminHeaders({ fresh: false })), 403]] as const) {
      expect(answer.status).toBe(status);
      expect(await answer.text()).not.toMatch(/MARK|0900/);
    }
    const refused: [object, number][] = [
      [{ customer: { ...to, name: " " } }, 400], [{ customer: { ...to, phone: "12345" } }, 400], [{ customer: { ...to, phone: "0900000000 x" } }, 400],
      [{ customer: {} }, 400], [{ visit: { model: "A", note: "" } }, 400], [{ visit: {} }, 400], [{ visits: 1, customer: to }, 409], [{ visits: 3, visit: { model: "Sample", note: "" } }, 409],
      [{ visits: "2", customer: to }, 404], [{ id: "nope", customer: to }, 404], [{}, 404], [{ customer: "x" }, 404], [{ customer: to, visit: { model: "Sample", note: "" } }, 404],
    ];
    for (const [body, status] of refused) expect((await correct(body)).status, JSON.stringify(body)).toBe(status);
    expect(await now()).toMatchObject({ name: "NAME-MARK", phone: "0900000000", model: "MODEL-MARK", note: "NOTE-MARK" });

    // Longer than the form allows is cut, and a plate is masked, as in the form.
    expect((await correct({ visit: { model: "NEW-MODEL", note: `ABC-1234 ${"n".repeat(300)}` } })).status).toBe(200);
    expect((await now()).model).toBe("NEW-MODEL");
    expect((await now()).note).toHaveLength(160);
    expect((await now()).note).not.toContain("1234");

    const asked = await correct({ customer: { ...to, phone: "0900000009" } });
    expect(asked.status).toBe(409);
    expect(await asked.json()).toMatchObject({ code: "joins", others: 1, names: ["OTHER-MARK"] });
    expect((await now()).phone).toBe("0900000000");
    for (const join of ["1", true, 2]) expect((await correct({ customer: { ...to, phone: "0900000009" }, join })).status).toBe(409);
    expect(await (await correct({ customer: to })).json()).toEqual({ ok: true });
    expect((await (await search("new-mark 0900000007")).json()).customers[0]).toHaveLength(2);
    expect((await correct({ customer: { ...to, phone: "0900000009" }, join: 1 })).status).toBe(200);
    expect((await (await search("0900000009")).json()).customers[0]).toHaveLength(3);

    const lines = (await audit.find({})).filter((l) => l.event.startsWith("customers.correct"));
    expect(new Set(lines.map((l) => l.about))).toEqual(new Set([id, null]));
    expect(JSON.stringify(lines) + logs.join()).not.toMatch(/MARK|MODEL|0900|ABC/);
  });

  it("survives anything sent as a search or an id", async () => {
    for (const q of [null, 5, {}, "x".repeat(5000)]) expect(await (await search(q)).json()).toEqual({ customers: [], count: 0, more: false, held: false });
    for (const id of [undefined, 5, "nope", "' or 1=1"]) expect((await customer(adminExport, { id })).status).toBe(404);
  });

  it("is not erased by the old settings or schedule", async () => {
    for (const key of ["BOOKING_RETENTION_DAYS", "BOOKING_SLOT_CAPACITY"]) vi.stubEnv(key, "1");
    const { crons } = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string }[] };
    expect(crons.map((c) => c.path)).toEqual(["/api/cron/sync", "/api/cron/manual-sources"]);
    await send();
    [...globalThis.__hfdBookings!.values()][0].date = "2020-01-07";
    expect((await (await search("name-mark")).json()).customers).toHaveLength(1);
  });
});
