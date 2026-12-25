import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { launchChecks, observePlaces } from "@/lib/launch/checks";
import { getPublishedPostBySlug, listPublishedPosts } from "@/lib/journal/store";

const random = () => randomBytes(24).toString("hex");
const env = {
  SUPABASE_URL: "https://database.example",
  SUPABASE_SERVICE_ROLE_KEY: random(),
  NEXT_PUBLIC_SITE_URL: "https://shop.example",
  LINE_OFFICIAL_ACCOUNT_ID: "@" + random(),
  LINE_CHANNEL_ACCESS_TOKEN: random(),
  LINE_CHANNEL_SECRET: random(),
  GOOGLE_PLACES_ID: random(),
  GOOGLE_PLACES_API_KEY: random(),
  ADMIN_RP_ID: "desk.example",
  ADMIN_ORIGIN: "https://desk.example",
  INSTAGRAM_PUBLISH_ENABLED: "true",
  INSTAGRAM_ACCESS_TOKEN: random(),
  CRON_SECRET: random(),
};
/** The shared folder is optional and has no probe. */
const wired = (c: { name: string }) => !c.name.includes("選用");
const healthy: typeof fetch = async input => {
  const url = new URL(String(input));
  if (url.pathname.endsWith("/info")) return Response.json({ basicId: env.LINE_OFFICIAL_ACCOUNT_ID });
  if (url.pathname.endsWith("/endpoint"))
    return Response.json({ active: true, endpoint: env.NEXT_PUBLIC_SITE_URL + "/api/line/webhook" });
  if (url.pathname.endsWith("/journal-photos")) return Response.json({ public: true });
  if (url.search.includes("select=id&revoked_at")) return Response.json([{ id: "a" }, { id: "b" }]);
  return Response.json([]);
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("launch readiness", () => {
  it("runs no probes without credentials and always reports the IG prerequisites", async () => {
    const transport = vi.fn(healthy);
    const report = await launchChecks({}, transport);
    expect(transport).not.toHaveBeenCalled();
    expect(report.checks.every(c => c.status === "未設定")).toBe(true);
    expect(report.checks.at(-1)?.next).toContain("instagram_business_content_publish");
    expect(Object.values(report.configured).every(v => v === false)).toBe(true);
  });

  it("only performs bounded reads, checks every table and exposes no values", async () => {
    observePlaces("google");
    const transport = vi.fn(healthy);
    const report = await launchChecks(env, transport);
    expect(transport).toHaveBeenCalledTimes(30);
    for (const [url, init] of transport.mock.calls) {
      expect(init).toMatchObject({ method: "GET", cache: "no-store", redirect: "error" });
      expect(init?.signal).toBeDefined();
      expect(["database.example", "api.line.me"]).toContain(new URL(String(url)).hostname);
      // Rows are never read, except the day the Instagram token ends and how many phones can sign in.
      if (/rest\/v1\/\w/.test(String(url))) expect(String(url)).toMatch(/\?limit=0$|bookings\?select=phone_key&limit=0$|instagram_account\?select=expires_at&limit=1$|admin_passkeys\?select=id&revoked_at=is\.null&rp_id=eq\.desk\.example&limit=3$/);
    }
    expect(report.checks.filter(c => /^(00[1-8]|010)/.test(c.name))).toHaveLength(24);
    expect(report.checks.find(c => c.name === "005 · bookings")).toMatchObject({ status: "就緒" });
    expect(report.checks.find(c => c.name === "010 · bookings.phone_key")).toMatchObject({ status: "就緒" });
    expect(report.checks.filter(wired).every(c => c.status === "就緒")).toBe(true);
    for (const check of report.checks) {
      expect(check.docs).toMatch(/^https:\/\//);
      expect(check.next).toBeTruthy();
    }
    for (const [key, value] of Object.entries(env)) {
      expect(report.configured[key]).toBe(true);
      if (value !== "true" && !key.startsWith("ADMIN_")) expect(JSON.stringify(report)).not.toContain(value);
    }
  });

  it("says when nobody, or only one phone, can sign in", async () => {
    for (const [rows, words] of [[[], "npm run admin:setup"], [[{ id: "a" }], "只有一支"]] as const) {
      const report = await launchChecks(env, async input => (String(input).includes("select=id&revoked_at") ? Response.json(rows) : healthy(input)));
      expect(report.checks.find(c => c.name.startsWith("後台登入"))).toMatchObject({ status: "未設定", next: expect.stringContaining(words) });
    }
  });

  it("says when the Instagram token has run out", async () => {
    const report = await launchChecks(env, async input =>
      String(input).includes("select=expires_at") ? Response.json([{ expires_at: "2020-01-01T00:00:00Z" }]) : healthy(input));
    expect(report.checks.at(-1)).toMatchObject({ status: "連線失敗", next: expect.stringContaining("過期") });
  });

  it("distinguishes missing schema, denied access, private storage and mismatched LINE settings", async () => {
    const report = await launchChecks(env, async input => {
      const url = String(input);
      if (url.includes("material_parts")) return Response.json({ code: "42501" }, { status: 403 });
      if (url.includes("journal-photos")) return Response.json({ public: false });
      if (url.includes("limit=0")) return Response.json({ code: "PGRST205" }, { status: 404 });
      if (url.endsWith("/info")) return Response.json({ basicId: random() });
      if (url.endsWith("/endpoint")) return Response.json({ active: true, endpoint: "https://other.example" });
      return healthy(input);
    });
    expect(report.checks.filter(c => c.status === "資料表缺少")).toHaveLength(23);
    expect(report.checks.find(c => c.name.includes("material_parts"))?.status).toBe("連線失敗");
    for (const c of report.checks.filter(c => /LINE|journal-photos/.test(c.name))) expect(c.status).toBe("未設定");
  });

  it("tells a missing bookings table from a missing phone_key, a dead network and a ready schema", async () => {
    const leak = { name: "測試客人", phone: "0900000000", phone_key: "0900000000", note: env.SUPABASE_SERVICE_ROLE_KEY };
    const bookingUrl = (input: RequestInfo | URL) => String(input).includes("/rest/v1/bookings");
    const missingTable = await launchChecks(env, async input =>
      bookingUrl(input) ? Response.json({ code: "PGRST205", message: JSON.stringify(leak) }, { status: 404 }) : healthy(input));
    expect(missingTable.checks.find(c => c.name === "005 · bookings")).toMatchObject({ status: "資料表缺少", next: expect.stringContaining("005") });
    expect(missingTable.checks.find(c => c.name === "010 · bookings.phone_key")).toMatchObject({ status: "資料表缺少", next: expect.stringContaining("005") });

    const oldTable = await launchChecks(env, async input => {
      const url = String(input);
      if (url.includes("select=phone_key")) return Response.json({ code: "PGRST204", hint: leak.phone }, { status: 400 });
      if (url.includes("/rest/v1/bookings")) return Response.json([leak]);
      return healthy(input);
    });
    expect(oldTable.checks.find(c => c.name === "005 · bookings")).toMatchObject({ status: "就緒" });
    expect(oldTable.checks.find(c => c.name === "010 · bookings.phone_key")).toMatchObject({
      status: "欄位缺少", next: expect.stringContaining("phone_key"),
    });

    const down = await launchChecks(env, async input => {
      if (bookingUrl(input)) throw new Error(JSON.stringify({ ...env, ...leak }));
      return healthy(input);
    });
    expect(down.checks.find(c => c.name === "005 · bookings")?.status).toBe("連線失敗");
    expect(down.checks.find(c => c.name === "010 · bookings.phone_key")?.status).toBe("連線失敗");

    const ready = await launchChecks(env, async input => bookingUrl(input) ? Response.json([leak]) : healthy(input));
    expect(ready.checks.find(c => c.name === "005 · bookings")?.status).toBe("就緒");
    expect(ready.checks.find(c => c.name === "010 · bookings.phone_key")?.status).toBe("就緒");

    for (const report of [missingTable, oldTable, down, ready]) {
      const text = JSON.stringify(report);
      expect(text).not.toContain(leak.phone);
      expect(text).not.toContain(leak.name);
      expect(text).not.toContain(env.SUPABASE_SERVICE_ROLE_KEY);
    }
  });

  it("isolates transport failures and reports the observed fallback without querying Google", async () => {
    observePlaces("fallback");
    const report = await launchChecks(env, async () => { throw new Error(JSON.stringify(env)); });
    expect(report.checks.filter(c => wired(c) && c.name !== "每日排程").every(c => c.status === "連線失敗")).toBe(true);
    for (const value of Object.values(env)) if (value !== "true") expect(JSON.stringify(report)).not.toContain(value);
  });
});

it("aborts stalled journal reads without retries or a false missing post", async () => {
  vi.stubEnv("SUPABASE_URL", env.SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", random());
  const stalled = vi.fn<typeof fetch>((_, init) => new Promise((_, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  }));
  vi.stubGlobal("fetch", stalled);
  const start = Date.now();
  const results = await Promise.allSettled([listPublishedPosts(), getPublishedPostBySlug("known-post")]);
  expect(results.map(r => r.status)).toEqual(["rejected", "rejected"]);
  expect(stalled).toHaveBeenCalledTimes(2);
  expect(Date.now() - start).toBeLessThan(3500);
});

it("distinguishes an empty gateway response from an empty result set", async () => {
  vi.stubEnv("SUPABASE_URL", env.SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", random());
  vi.stubGlobal("fetch", vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json([])));
  await expect(getPublishedPostBySlug("known-post")).rejects.toThrow();
  await expect(getPublishedPostBySlug("missing")).resolves.toBeNull();
});
