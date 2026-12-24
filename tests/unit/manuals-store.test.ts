// One contract, two backends: process memory, and 007_service_manuals.sql on a
// throwaway local Postgres (unix socket only), as in booking-store.test.ts.
import { execFile, execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { memoryManualStore, resetMemoryManuals, supabaseManualStore, type ManualStore, type NewShopManual } from "@/lib/manuals/store";
import type { Fingerprint } from "@/lib/manuals/types";

const run = promisify(execFile);
const print = (sha256: string): Fingerprint => ({ etag: null, lastModified: null, length: 3, sha256 });
const own: NewShopManual = { brand: "kymco", model: "GP 125", title: "GP 125 維修手冊", edition: "2021", location: "辦公室", link: "https://drive.example/private", addedBy: "王師傅" };

function postgresBin() {
  const roots = [process.env.PG_BIN ?? ""];
  for (const [base, tail] of [["/opt/homebrew/opt", "bin"], ["/usr/local/opt", "bin"], ["/usr/lib/postgresql", "bin"]])
    if (existsSync(base)) roots.push(...readdirSync(base).filter((d) => /^(postgresql@)?\d+$/.test(d)).sort().reverse().map((d) => join(base, d, tail)));
  return roots.find((dir) => dir && ["initdb", "pg_ctl", "psql"].every((name) => existsSync(join(dir, name))));
}

const bin = postgresBin();
let dir = "";
const psqlArgs = (sql: string) => ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-h", dir, "-U", "postgres", "-d", "postgres", "-c", sql];
const psql = async (sql: string) => (await run(join(bin!, "psql"), psqlArgs(sql))).stdout.trim();
const literal = (value: unknown) => (value === null ? "null" : `'${(typeof value === "object" ? JSON.stringify(value) : String(value)).replaceAll("'", "''")}'`);

/** The slice of PostgREST that supabase-js rpc() uses, always as service_role. */
const postgrest = async (url: string | URL | Request, init?: RequestInit) => {
  const name = /\/rpc\/([a-z_]+)$/.exec(String(url))![1];
  const args = Object.entries(JSON.parse(String(init?.body ?? "{}"))).map(([k, v]) => `${k} := ${literal(v)}`);
  const out = await psql(`set role service_role; select to_jsonb(public.${name}(${args.join(", ")}))`);
  return new Response(out || "null", { headers: { "content-type": "application/json" } });
};

function contract(make: () => ManualStore, reset: () => Promise<void>) {
  let store: ManualStore;
  beforeEach(async () => {
    await reset();
    store = make();
  });
  const state = async () => (await store.states()).find((s) => s.id === "doc-a")!;
  const save = (result: "ok" | "changed" | "missing" | "unreachable" | "blocked", sha?: string) => store.saveChecks([{ id: "doc-a", result, seen: sha ? print(sha) : null }]);
  const confirm = (changedAt: string | null, outcome: "still_valid" | "needs_update" = "still_valid") => store.confirm({ id: "doc-a", changedAt, by: "王師傅", outcome, note: "第 3 頁" });

  it("keeps, lists and removes the shop's own manuals", async () => {
    const first = await store.addShopManual(own);
    expect(first).toMatchObject(own);
    const second = await store.addShopManual({ ...own, title: "O'Neil \\ \"引號\"", link: "" });
    expect((await store.shopManuals()).map((m) => m.title).sort()).toEqual([first.title, second.title].sort());
    expect(await store.removeShopManual(first.id)).toBe(true);
    expect(await store.removeShopManual(first.id)).toBe(false);
    expect(await store.removeShopManual(randomUUID())).toBe(false);
    expect((await store.shopManuals()).map((m) => m.id)).toEqual([second.id]);
  });

  it("accepts what it sees until something changes", async () => {
    await save("ok", "one");
    expect(await state()).toMatchObject({ result: "ok", seen: print("one"), accepted: print("one"), changedAt: null, confirmedBy: null });
    await save("unreachable");
    expect(await state()).toMatchObject({ result: "unreachable", seen: print("one"), accepted: print("one"), changedAt: null });
  });

  it("holds a flag through later checks until a named technician confirms", async () => {
    await save("ok", "one");
    await save("changed", "two");
    const { changedAt } = await state();
    expect(Number.isNaN(Date.parse(changedAt!))).toBe(false);
    await save("changed", "two");
    await save("unreachable");
    await save("ok", "one");
    expect(await state()).toMatchObject({ changedAt, accepted: print("one") });
    expect(await confirm(changedAt, "needs_update")).toBe("ok");
    expect(await state()).toMatchObject({ changedAt: null, confirmedBy: "王師傅", outcome: "needs_update", note: "第 3 頁" });
    expect((await state()).confirmedAt).toBeTruthy();
  });

  it("refuses to confirm a change the technician has not seen", async () => {
    await save("changed", "two");
    const { changedAt } = await state();
    await new Promise((r) => setTimeout(r, 5));
    await save("changed", "three");
    expect(await confirm(changedAt)).toBe("stale");
    const now = (await state()).changedAt;
    expect(now).not.toBe(changedAt);
    expect(await confirm(now)).toBe("ok");
    expect(await confirm(now)).toBe("stale");
    expect(await state()).toMatchObject({ accepted: print("three"), changedAt: null });
    expect(await store.confirm({ id: "doc-b", changedAt: now, by: "x", outcome: "still_valid", note: "" })).toBe("not_found");
  });

  it("flags a dead link, which has no fingerprint", async () => {
    await save("ok", "one");
    await save("missing");
    const { changedAt } = await state();
    expect(changedAt).toBeTruthy();
    await save("missing");
    expect(await state()).toMatchObject({ result: "missing", changedAt, seen: null, accepted: print("one") });
  });
}

describe("memory manual store", () => contract(memoryManualStore, async () => resetMemoryManuals()));

describe.skipIf(!bin)("007_service_manuals.sql on Postgres", () => {
  beforeAll(() => {
    dir = mkdtempSync("/tmp/hfd-pg-");
    const env = { ...process.env, LC_ALL: "C" };
    execFileSync(join(bin!, "initdb"), ["-D", join(dir, "db"), "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale", "--no-sync"], { stdio: "ignore", env });
    execFileSync(join(bin!, "pg_ctl"), ["-D", join(dir, "db"), "-w", "-l", join(dir, "log"), "-o", `-k ${dir} -c listen_addresses='' -c fsync=off`, "start"], { stdio: "ignore", env });
    // Same roles and default grants as a hosted Supabase project.
    const roles = `create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
      grant usage on schema public to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;
    execFileSync(join(bin!, "psql"), psqlArgs(roles));
    execFileSync(join(bin!, "psql"), psqlArgs(readFileSync("supabase/migrations/007_service_manuals.sql", "utf8")));
  }, 60_000);
  afterAll(() => {
    if (!dir) return;
    try {
      execFileSync(join(bin!, "pg_ctl"), ["-D", join(dir, "db"), "-m", "immediate", "-w", "stop"], { stdio: "ignore" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  const make = () => supabaseManualStore("http://127.0.0.1:9", randomBytes(16).toString("hex"), postgrest as typeof fetch);
  contract(make, async () => void (await psql("truncate public.manual_shop, public.manual_sources, public.manual_confirmations")));

  it("keeps every confirmation, and gives nobody a way to rewrite one", async () => {
    await psql("truncate public.manual_shop, public.manual_sources, public.manual_confirmations");
    const store = make();
    for (const sha of ["one", "two"]) {
      await store.saveChecks([{ id: "doc-a", result: "changed", seen: print(sha) }]);
      await store.confirm({ id: "doc-a", changedAt: (await store.states())[0].changedAt, by: sha, outcome: "still_valid", note: "" });
    }
    expect(await psql("select string_agg(confirmed_by, ',' order by id) from public.manual_confirmations")).toBe("one,two");
    for (const sql of ["update public.manual_confirmations set note = 'x'", "delete from public.manual_confirmations"])
      await expect(psql(`set role service_role; ${sql}`), sql).rejects.toThrow(/permission denied/);
  });

  it("refuses a plain http link or a manual with no place", async () => {
    await expect(psql(`select public.manual_shop_add('sym', '', 't', '', '', 'http://a.test', 'x')`)).rejects.toThrow(/check constraint/);
    await expect(psql(`select public.manual_shop_add('sym', '', 't', '', '', '', 'x')`)).rejects.toThrow(/check constraint/);
  });

  it("denies anon and authenticated every read, write and function", async () => {
    const functions = (await psql("select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'manual%'")).split("\n");
    expect(functions.length).toBeGreaterThanOrEqual(8);
    for (const table of ["manual_shop", "manual_sources", "manual_confirmations"]) {
      expect(await psql(`select relrowsecurity from pg_class where oid = 'public.${table}'::regclass`)).toBe("t");
      for (const role of ["anon", "authenticated"])
        for (const sql of [`select * from public.${table}`, `insert into public.${table} default values`, `delete from public.${table}`])
          await expect(psql(`set role ${role}; ${sql}`), `${role}: ${sql}`).rejects.toThrow(/permission denied/);
    }
    for (const role of ["anon", "authenticated"])
      for (const f of functions) expect(await psql(`select has_function_privilege('${role}', '${f}', 'execute')`), `${role} ${f}`).toBe("f");
  });
});
