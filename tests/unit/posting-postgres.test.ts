// The same flows as production sees them: 002 and 006 on a real Postgres. The
// constraints, conditional updates and row security are what keep two servers
// from doing the same thing twice, so they are tested where they live.

import { createHmac } from "node:crypto";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getJob, requestInstagram } from "@/lib/instagram/queue";
import { runImport } from "@/lib/import/run";
import { getActiveDraftForOwner, listDraftsForAdmin, listPublishedPosts } from "@/lib/journal/store";
import { handleLineWebhook } from "@/lib/line/webhook";
import { createLoginLink, deviceCookie, MAX_MISSES, readDevice, redeemLogin } from "@/lib/post/devices";
import { listPublicVehicles, listVehicles } from "@/lib/vehicles/store";
import { LocalPostgres, postgresBin } from "../fixtures/postgres";

const bin = postgresBin();
const KEY = "fixture-channel";
const OWNER = `U${"1".repeat(32)}`;
const TABLES = ["line_webhook_events", "line_sessions", "journal_drafts", "journal_photos", "vehicles", "vehicle_photos", "instagram_posts", "instagram_account", "post_devices", "post_links", "album_items"];

describe.skipIf(!bin)("006_posting_and_vehicles.sql on Postgres", () => {
  const pg = new LocalPostgres(bin!);
  let answers: string[] = [];
  let clock = 0;
  let seq = 0;
  const jpeg = (n: number) => sharp({ create: { width: 40, height: 30, channels: 3, background: { r: (n * 29) % 256, g: 40, b: 90 } } }).jpeg().toBuffer();
  const transport = async (url: string, init: RequestInit) => {
    const id = /message\/(\d+)\/content/.exec(url)?.[1];
    if (id) return new Response(new Uint8Array(await jpeg(Number(id))), { headers: { "content-type": "image/jpeg" } });
    answers.push(String(init.body));
    return new Response("{}");
  };
  const send = (...parts: object[]) => {
    const body = JSON.stringify({ events: parts.map((p) => ({ webhookEventId: `e${++seq}`, replyToken: "r", timestamp: (clock += 1000), source: { type: "user", userId: OWNER }, ...p })) });
    const headers = { "x-line-signature": createHmac("sha256", KEY).update(body).digest("base64") };
    return handleLineWebhook(new Request("http://x", { method: "POST", headers, body }), { transport, pause: async () => {} });
  };
  const image = (id: number, index: number, total: number, set = "s") => ({ type: "message", message: { id: String(id), type: "image", imageSet: { id: set, index, total } } });
  const words = (text: string) => ({ type: "message", message: { id: "t", type: "text", text } });
  const button = (action: string) => [...answers.at(-1)!.matchAll(/"data":"([^"]+)"/g)].map((m) => m[1]).find((d) => new URLSearchParams(d).get("action") === action)!;

  beforeAll(() => pg.start(["002_line_and_journal.sql", "006_posting_and_vehicles.sql", "008_admin_signin.sql"]), 60_000);
  afterAll(() => pg.stop());
  beforeEach(async () => {
    await pg.sql(`truncate ${TABLES.map((t) => `public.${t}`).join(", ")} cascade`);
    answers = [];
    clock = Date.now() - 60_000;
    vi.stubGlobal("fetch", pg.fetch);
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:9");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fixture");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("LINE_CHANNEL_SECRET", KEY);
    vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "x");
    vi.stubEnv("LINE_OWNER_USER_IDS", OWNER);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://haofada.test");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("a batch delivered to five servers at once is one draft, in order, with one answer", async () => {
    await Promise.all([4, 2, 5, 1, 3].map((n) => send(image(n, n, 5))));
    const draft = (await getActiveDraftForOwner(`line:${OWNER}`))!;
    expect(draft.photos.map((p) => p.sourceKey)).toEqual(["line:1", "line:2", "line:3", "line:4", "line:5"]);
    expect(answers).toHaveLength(1);
    expect(pg.files.size).toBeGreaterThanOrEqual(5);
  }, 20_000);

  it("a bike goes from photos to the site to sold", async () => {
    await send(image(11, 1, 2), image(12, 2, 2));
    await send(words("二手車 勁戰 125 2019 23000公里 45000元"));
    expect((await listVehicles(["draft"]))[0]).toMatchObject({ name: "勁戰 125", priceTwd: 45000, unresolved: [] });
    const publish = button("v_publish");
    await Promise.all([send({ type: "postback", postback: { data: publish } }), send({ type: "postback", postback: { data: publish } })]);
    expect(await listPublicVehicles("used")).toMatchObject([{ name: "勁戰 125", sold: false, photos: [{}, {}] }]);
    await send(words("勁戰 已售出"));
    expect((await listPublicVehicles("used"))[0].sold).toBe(true);
  }, 20_000);

  it("a repair keeps its parts and manual, and is published once", async () => {
    await send(image(21, 1, 1), words("迪爵 換機油\n原廠零件：機油濾芯 15410-ABC-000\n依手冊：迪爵 125 維修手冊"));
    await send({ type: "postback", postback: { data: button("publish_web") } });
    const mine = (await listPublishedPosts()).filter((p) => p.source === "line");
    expect(mine).toMatchObject([{ genuineParts: [{ name: "機油濾芯", partNo: "15410-ABC-000" }], manualRef: { title: "迪爵 125 維修手冊" } }]);
  }, 20_000);

  it("one queue row per article, one use per link, one import per file", async () => {
    await Promise.all(Array.from({ length: 6 }, () => requestInstagram("journal", "jd_x").catch(() => null)));
    expect(await pg.sql("select count(*) from public.instagram_posts")).toBe("1");
    expect(await getJob("journal", "jd_x")).toMatchObject({ status: "pending" });

    const { token } = await createLoginLink();
    const keys = (await Promise.all(Array.from({ length: 6 }, () => redeemLogin(token, "phone")))).filter(Boolean);
    expect(keys).toHaveLength(1);
    expect(await readDevice(new Request("http://x", { headers: { cookie: deviceCookie(keys[0]).split(";")[0] } }))).toBeTruthy();
    expect(await pg.sql("select token_hash from public.post_devices")).not.toContain(keys[0]!);

    // Forty guesses sent together are forty, not one or two.
    const open = await createLoginLink();
    const guesses = Array.from({ length: 40 }, (_, i) => String((Number(open.code) + i + 1) % 100_000_000).padStart(8, "0"));
    expect((await Promise.all(guesses.map((g) => redeemLogin(g, "x")))).filter(Boolean)).toEqual([]);
    expect(await pg.sql("select misses from public.post_links where used_at is null")).toBe("40");
    await pg.sql(`update public.post_links set misses = ${MAX_MISSES - 1} where used_at is null`);
    await redeemLogin(guesses[0], "x");
    expect(await redeemLogin(open.code, "x")).toBeNull();
    expect(await redeemLogin(open.token, "x")).toBeTruthy();

    const at = Date.now() - 3_600_000;
    const files = [31, 32, 33].map((n) => ({ key: `drive:${n}`, kind: "journal" as const, folder: { id: "f", caption: "迪爵 換機油" }, mimeType: "image/jpeg", size: 1, addedAt: at, takenAt: at + n }));
    const source = { list: async () => files, download: async (f: { key: string }) => ({ data: await jpeg(Number(f.key.slice(6))), mimeType: "image/jpeg" }) };
    const both = await Promise.all([1, 2].map(() => runImport({ budgetMs: 20_000, source, transport })));
    expect(both[0].photos + both[1].photos).toBe(3);
    expect((await listDraftsForAdmin()).filter((d) => d.source === "album").map((d) => d.photos.length)).toEqual([3]);
  }, 30_000);

  it("lets nobody but the server in", async () => {
    await send(image(41, 1, 1), words("迪爵 換機油"));
    await send({ type: "postback", postback: { data: button("publish_web") } });
    for (const table of TABLES) {
      expect(await pg.sql(`select relrowsecurity from pg_class where oid = 'public.${table}'::regclass`), table).toBe("t");
      expect(await pg.sql(`select count(*) from pg_policies where tablename = '${table}'`), table).toBe("0");
      for (const role of ["anon", "authenticated"])
        for (const sql of [`select * from public.${table}`, `delete from public.${table}`]) await expect(pg.sql(`set role ${role}; ${sql}`), `${role} ${table}`).rejects.toThrow(/permission denied/);
    }
  }, 30_000);

  it("refuses values the shop could not have meant", async () => {
    for (const [column, value] of [["price_twd", 5], ["mileage_km", -1], ["year", 1800], ["status", "'maybe'"]])
      await expect(pg.sql(`insert into public.vehicles (id, kind, source, owner_ref, ${column}) values ('u-test', 'used', 'line', 'x', ${value})`)).rejects.toThrow(/violates check constraint/);
  });
});
