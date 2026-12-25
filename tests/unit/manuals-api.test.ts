import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/admin/manuals/route";
import { GET as cron } from "@/app/api/cron/manual-sources/route";
import { library } from "@/lib/manuals/library";
import { memoryManualStore, resetMemoryManuals, supabaseManualStore, type ManualStore } from "@/lib/manuals/store";
import { adminHeaders } from "../fixtures/admin";

// Lets one test break the manuals' database alone. The database variables would also close the demo sign-in.
let broken: ManualStore | null = null;
vi.mock("@/lib/manuals/store", async (original) => {
  const real = await original<typeof import("@/lib/manuals/store")>();
  return { ...real, getManualStore: () => broken ?? real.getManualStore() };
});

const secret = () => randomBytes(32).toString("hex");
const CRON = secret();
let logs: string[];
let owner: { cookie: string };

beforeEach(async () => {
  broken = null;
  resetMemoryManuals();
  for (const [k, v] of Object.entries({ SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "", CRON_SECRET: CRON })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no network in this test"); }));
  logs = [];
  for (const level of ["log", "info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...args) => void logs.push(args.join(" ")));
  owner = await adminHeaders();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const read = (headers: Record<string, string> = owner) => GET(new Request("http://localhost/api/admin/manuals", { headers }));
const send = (body: unknown, headers: Record<string, string> = owner) =>
  POST(new Request("http://localhost/api/admin/manuals", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "content-type": "application/json", ...headers } }));
const own = { action: "add", brand: "kymco", model: "GP 125", title: "GP 125 維修手冊", edition: "", location: "辦公室", link: "", by: "王師傅" };
const source = library.sources[0].id;

describe("/api/admin/manuals", () => {
  it("is closed without the owner login", async () => {
    expect((await read({})).status).toBe(401);
    expect((await read({ authorization: "Bearer wrong" })).status).toBe(401);
    expect((await send(own, {})).status).toBe(401);
    vi.stubEnv("NODE_ENV", "production");
    expect((await read()).status).toBe(503);
  });

  it("serves the library without the check's fingerprints, and is never cached", async () => {
    const res = await read();
    expect(res.headers.get("cache-control")).toContain("no-store");
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ ok: true, storage: true, shop: [], states: [] });
    expect(JSON.parse(text).facts).toHaveLength(library.facts.length);
    expect(text).not.toMatch(/sha256|baseline/);
  });

  it("still serves every value when the shop's own notes cannot be read", async () => {
    broken = supabaseManualStore("http://127.0.0.1:9", secret());
    const down = await (await read()).json();
    expect(down).toMatchObject({ ok: true, storage: false });
    expect(down.facts).toHaveLength(library.facts.length);
    expect((await send({ ...own, link: "https://drive.example/PRIVATE" })).status).toBe(502);
    expect(logs.join()).not.toContain("PRIVATE");
  });

  it("registers and removes a manual, and checks each field", async () => {
    const { manual } = await (await send(own)).json();
    expect(manual).toMatchObject({ brand: "kymco", title: own.title, addedBy: "王師傅" });
    for (const [patch, error] of [
      [{ brand: "nobody" }, "invalid"], [{ title: "" }, "invalid"], [{ title: "x".repeat(121) }, "invalid"], [{ title: "a\nb" }, "invalid"], [{ by: "" }, "invalid"],
      [{ location: "", link: "" }, "no_place"], [{ link: "http://a.test/x" }, "bad_link"], [{ link: "javascript:alert(1)" }, "bad_link"],
    ] as const) {
      const res = await send({ ...own, ...patch });
      expect([res.status, (await res.json()).error], JSON.stringify(patch)).toEqual([422, error]);
    }
    expect((await (await read()).json()).shop).toHaveLength(1);
    expect((await send({ action: "remove", id: "1" })).status).toBe(422);
    expect((await send({ action: "remove", id: manual.id })).status).toBe(200);
    expect((await send({ action: "remove", id: manual.id })).status).toBe(404);
  });

  it("confirms a change only with a name, for the change that was read", async () => {
    await memoryManualStore().saveChecks([{ id: source, result: "changed", seen: null }]);
    const { states } = await (await read()).json();
    const ask = { action: "confirm", source, changedAt: states[0].changedAt, by: "王師傅", outcome: "still_valid", note: "" };
    for (const patch of [{ by: "" }, { by: " " }, { outcome: "rewrite" }, { source: "nope" }, { changedAt: null }]) expect((await send({ ...ask, ...patch })).status, JSON.stringify(patch)).toBe(422);
    expect((await send({ ...ask, changedAt: "2026-01-01T00:00:00.000Z" })).status).toBe(409);
    const before = JSON.stringify(library.facts);
    expect((await send(ask)).status).toBe(200);
    expect(JSON.stringify(library.facts)).toBe(before);
    expect((await (await read()).json()).states[0]).toMatchObject({ changedAt: null, confirmedBy: "王師傅", outcome: "still_valid" });
  });

  it("refuses anything else", async () => {
    for (const body of ["", "[]", "{", "x".repeat(5000), { action: "set", value: "9 公升" }]) expect((await send(body)).status).toBe(400);
  });

  it("wants a same-origin request, and a fresh passkey check to delete", async () => {
    expect((await send({ action: "remove", id: "1" }, await adminHeaders({ fresh: false }))).status).toBe(403);
    expect((await send(own, { ...owner, host: "localhost", origin: "https://evil.test", "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});

describe("/api/cron/manual-sources", () => {
  const call = (headers: Record<string, string> = {}) => cron(new Request("http://localhost/api/cron/manual-sources", { headers }));
  it("needs the secret, and a place to write", async () => {
    expect((await call()).status).toBe(401);
    expect((await call({ authorization: `Bearer ${secret()}` })).status).toBe(401);
    vi.stubEnv("NODE_ENV", "production");
    expect((await call({ authorization: `Bearer ${CRON}` })).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call({ authorization: "Bearer " })).status).toBe(503);
  });
});
