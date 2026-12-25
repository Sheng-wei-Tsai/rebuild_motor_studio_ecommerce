import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as session, POST as sessionAct } from "@/app/api/admin/session/route";
import { adminMode, adminReady, passkeyConfig } from "@/lib/admin/config";
import { record } from "@/lib/admin/audit";
import { network } from "@/lib/admin/limits";
import { audit, sessions } from "@/lib/admin/tables";
import { forAdmin, type AdminOptions } from "@/lib/journal/admin-http";
import { resetMemoryTables } from "@/lib/store/table";
import { adminHeaders } from "../fixtures/admin";

const MINUTE = 60_000;
beforeEach(() => {
  resetMemoryTables();
  for (const key of ["ADMIN_RP_ID", "ADMIN_ORIGIN", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SITE_URL"]) vi.stubEnv(key, "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const call = (headers: Record<string, string>, options?: AdminOptions, method = "GET") =>
  forAdmin(new Request("http://localhost/api/admin/x", { method, headers, ...(method === "GET" ? {} : { body: "{}" }) }), async (who) => ({ who }), options);
const JSON_TYPE = { "content-type": "application/json", host: "localhost" };

describe("forAdmin", () => {
  it("says who is asking, and turns strangers away", async () => {
    expect((await call({})).status).toBe(401);
    expect((await call({ cookie: "hfd-admin-demo=guess" })).status).toBe(401);
    expect((await call({ authorization: "Bearer anything" })).status).toBe(401);
    const { who } = await (await call(await adminHeaders())).json();
    expect(who).toMatchObject({ mode: "demo", person: { name: "示範" }, device: { name: "示範裝置" } });
    expect(Date.parse(who.freshUntil)).toBeGreaterThan(Date.now());
  });

  it("asks for a fresh check only where it is wanted", async () => {
    const old = await adminHeaders({ fresh: false });
    expect((await call(old)).status).toBe(200);
    const refused = await call(old, { fresh: true });
    expect([refused.status, (await refused.json()).code]).toEqual([403, "fresh_passkey"]);
    expect((await call(await adminHeaders(), { fresh: true })).status).toBe(200);
  });

  it("writes the log line first, and does nothing when that fails", async () => {
    const headers = await adminHeaders();
    await call(headers, { log: "customers.export" });
    expect(await audit.find({})).toMatchObject([{ event: "customers.export" }]);
    const work = vi.fn(async () => ({}));
    vi.spyOn(audit, "insert").mockRejectedValueOnce(new Error("down"));
    await expect(forAdmin(new Request("http://localhost/", { headers }), work, { log: "customers.export" })).rejects.toThrow();
    expect(work).not.toHaveBeenCalled();
    await expect(record("王小明 0900000000")).rejects.toThrow();
  });

  it("takes a change only as JSON from its own page", async () => {
    const headers = await adminHeaders();
    expect((await call({ ...headers, ...JSON_TYPE }, {}, "POST")).status).toBe(200);
    expect((await call({ ...headers, host: "localhost", "content-type": "text/plain" }, {}, "POST")).status).toBe(403);
    expect((await call({ ...headers, ...JSON_TYPE, origin: "https://evil.test" }, {}, "POST")).status).toBe(403);
    expect((await call({ ...headers, ...JSON_TYPE, "sec-fetch-site": "cross-site" }, {}, "POST")).status).toBe(403);
  });
});

describe("sessions", () => {
  it("run out after 30 idle minutes, and after 12 hours however busy", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const idle = await adminHeaders();
    vi.advanceTimersByTime(29 * MINUTE);
    expect((await call(idle)).status).toBe(200);
    vi.advanceTimersByTime(29 * MINUTE);
    expect((await call(idle)).status).toBe(200);
    vi.advanceTimersByTime(31 * MINUTE);
    expect((await call(idle)).status).toBe(401);
    const busy = await adminHeaders();
    for (let i = 0; i < 36; i++, vi.advanceTimersByTime(20 * MINUTE)) expect((await call(busy)).status, `${i}`).toBe(200);
    expect((await call(busy)).status).toBe(401);
  });

  it("store a hash, get a new key at each sign-in, and end at sign-out", async () => {
    const act = (body: unknown, headers: Record<string, string> = {}) =>
      sessionAct(new Request("http://localhost/api/admin/session", { method: "POST", headers: { ...JSON_TYPE, ...headers }, body: JSON.stringify(body) }));
    const first = (await act({ action: "demo" })).headers.get("set-cookie")!;
    expect(first).toMatch(/HttpOnly; SameSite=Strict/);
    const cookie = first.split(";")[0];
    expect(JSON.stringify(await sessions.find({}))).not.toContain(cookie.split("=")[1]);
    const second = (await act({ action: "demo" }, { cookie })).headers.get("set-cookie")!.split(";")[0];
    expect(second).not.toBe(cookie);
    expect((await call({ cookie })).status).toBe(401);
    expect((await call({ cookie: second })).status).toBe(200);
    expect((await act({ action: "logout" }, { cookie: second })).headers.get("set-cookie")).toContain("Max-Age=0");
    expect((await call({ cookie: second })).status).toBe(401);
  });
});

describe("where the desk may open", () => {
  const good = { NODE_ENV: "production", ADMIN_RP_ID: "desk.shop.test", ADMIN_ORIGIN: "https://desk.shop.test", NEXT_PUBLIC_SITE_URL: "https://shop.test", SUPABASE_URL: "http://127.0.0.1:9", SUPABASE_SERVICE_ROLE_KEY: "x" };
  const env = (patch: Record<string, string> = {}) => {
    for (const [k, v] of Object.entries({ ...good, ...patch })) vi.stubEnv(k, v);
  };

  it("wants one https host, written the same way twice", () => {
    expect(passkeyConfig(good)).toEqual({ rpId: "desk.shop.test", origin: "https://desk.shop.test", host: "desk.shop.test", site: "https://shop.test" });
    // A second free address works like a name of the shop's own.
    expect(passkeyConfig({ ...good, ADMIN_RP_ID: "shop-desk.vercel.app", ADMIN_ORIGIN: "https://shop-desk.vercel.app", NEXT_PUBLIC_SITE_URL: "https://shop.vercel.app" })).toMatchObject({ rpId: "shop-desk.vercel.app" });
    for (const name of ["localhost", "desk.localhost"]) expect(passkeyConfig({ ADMIN_RP_ID: name, ADMIN_ORIGIN: `http://${name}:3231` })).not.toBeNull();
    for (const [ADMIN_RP_ID, ADMIN_ORIGIN] of [
      ["shop.test", ""], ["", "https://shop.test"], ["shop.test", "http://shop.test"], ["shop.test", "https://shop.test/"], ["shop.test", "https://shop.test/admin"],
      ["other.test", "https://shop.test"], ["hop.test", "https://shop.test"], ["test", "https://shop.test"], ["vercel.app", "https://shop.vercel.app"], ["127.0.0.1", "http://127.0.0.1"],
      // A parent name would let every other host below it ask for the shop's passkeys.
      ["shop.test", "https://desk.shop.test"],
    ]) expect(passkeyConfig({ ADMIN_RP_ID, ADMIN_ORIGIN }), `${ADMIN_RP_ID} ${ADMIN_ORIGIN}`).toBeNull();
  });

  it("stays shut in production when the public pages share its host, or have no address", () => {
    for (const site of ["", "not an address", "https://desk.shop.test", "https://desk.shop.test/", "http://desk.shop.test:8080"]) {
      env({ NEXT_PUBLIC_SITE_URL: site });
      expect(adminMode(), site).toBe("unavailable");
    }
  });

  it("is ready only with a whole setting and a database", () => {
    env();
    expect(adminReady()).toBe(true);
    for (const patch of [{ ADMIN_RP_ID: "" }, { ADMIN_ORIGIN: "" }, { ADMIN_RP_ID: "typo.test" }, { SUPABASE_URL: "" }, { SUPABASE_SERVICE_ROLE_KEY: "" }] as Record<string, string>[]) {
      env(patch);
      expect(adminMode(), JSON.stringify(patch)).toBe("unavailable");
    }
  });

  it("never offers the demo in a production build, preview deployments included", async () => {
    for (const extra of [{}, { VERCEL_ENV: "preview" }, { VERCEL_ENV: "development" }, { DEMO_PAGES_ENABLED: "true" }] as Record<string, string>[]) {
      env({ ADMIN_RP_ID: "", ADMIN_ORIGIN: "", ...extra });
      expect(adminMode()).toBe("unavailable");
      const res = await sessionAct(new Request("http://localhost/api/admin/session", { method: "POST", headers: JSON_TYPE, body: '{"action":"demo"}' }));
      expect([res.status, res.headers.get("set-cookie")]).toEqual([503, null]);
    }
  });

  it("offers no demo in development either, once a real database is connected", () => {
    env({ NODE_ENV: "development", ADMIN_RP_ID: "", ADMIN_ORIGIN: "" });
    expect(adminMode()).toBe("unavailable");
    vi.stubEnv("SUPABASE_URL", "");
    expect(adminMode()).toBe("demo");
  });

  it("turns away an address that is not the desk's own", async () => {
    env();
    const at = async (host: string) => (await session(new Request(`https://${host}/api/admin/session`, { headers: { host } }))).json();
    for (const host of ["branch.vercel.app", "shop.test"]) expect(await at(host)).toEqual({ signedIn: false, mode: "unavailable", error: "wrong_address" });
    expect((await call({ host: "branch.vercel.app" })).status).toBe(503);
  });

  it("stays shut when the database does not answer", async () => {
    env();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    const cookie = `__Host-hfd-admin=${"a".repeat(43)}`;
    const res = await call({ host: "desk.shop.test", cookie });
    expect([res.status, (await res.json()).error]).toEqual([503, "storage"]);
    vi.unstubAllGlobals();
  });
});

it("counts an IPv6 home as one address, and an IPv4 address the same however it is written", () => {
  expect(network("203.0.113.9")).toBe("203.0.113.9");
  expect(network("::ffff:203.0.113.9")).toBe("203.0.113.9");
  expect(network("2001:db8:1:2:aaaa::1")).toBe(network("2001:0db8:0001:0002::ffff"));
  expect(network("2001:db8:1:3::1")).not.toBe(network("2001:db8:1:2::1"));
  expect(network("::1")).toBe("0:0:0:0");
});
