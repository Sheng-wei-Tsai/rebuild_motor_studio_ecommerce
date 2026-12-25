// The same sign-in as production sees it, and what 008_admin_signin.sql itself refuses.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LocalPostgres, postgresBin } from "../fixtures/postgres";
import { signInContract, TABLES } from "../fixtures/signin-contract";

// notifyOwners is called after the answer; here there is no Next request to wait for.
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => unknown) => void work() }));

const bin = postgresBin();

describe.skipIf(!bin)("008_admin_signin.sql on Postgres", { timeout: 30_000 }, () => {
  const pg = new LocalPostgres(bin!);
  beforeAll(() => pg.start(["008_admin_signin.sql"]), 60_000);
  afterAll(() => pg.stop());

  signInContract(pg);
  const as = (role: string, sql: string) => pg.sql(`set role ${role}; ${sql}`);
  const person = randomUUID(), phone = randomUUID();
  const seed = () => pg.sql(`insert into public.admin_people (id, name) values ('${person}', '甲');
      insert into public.admin_passkeys (id, person_id, credential_id, public_key, rp_id, name, added_by) values ('${phone}', '${person}', '${"c".repeat(43)}', '${"k".repeat(100)}', 'shop.test', 'iPhone', 'setup')`);

  it("lets nobody but the server in, and the server only as far as needed", async () => {
    await seed();
    for (const table of TABLES.split(", ")) {
      expect(await pg.sql(`select relrowsecurity from pg_class where oid = 'public.${table}'::regclass`)).toBe("t");
      for (const role of ["anon", "authenticated"])
        for (const sql of [`select 1 from public.${table}`, `delete from public.${table}`]) await expect(as(role, sql), `${role} ${sql}`).rejects.toThrow(/permission denied/);
      await expect(as("service_role", `delete from public.${table}`), table).rejects.toThrow(/permission denied/);
      await expect(as("service_role", `truncate public.${table} cascade`), table).rejects.toThrow(/permission denied/);
    }
    for (const f of (await pg.sql("select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace")).split("\n"))
      for (const role of ["anon", "authenticated"]) expect(await pg.sql(`select has_function_privilege('${role}', '${f}', 'execute')`), f).toBe("f");
    for (const role of ["anon", "authenticated"])
      expect(await pg.sql(`select has_sequence_privilege('${role}', 'public.admin_audit_id_seq', 'usage, select, update')`)).toBe("f");
    // The parts that decide who gets in cannot be rewritten in place.
    for (const sql of [
      "update public.admin_passkeys set public_key = public_key", "update public.admin_passkeys set person_id = person_id", "update public.admin_passkeys set revoked_at = null",
      "update public.admin_codes set used_at = null", "update public.admin_people set removed_at = null",
      `insert into public.admin_people (id, name) values (gen_random_uuid(), '乙')`, "insert into public.admin_passkeys select * from public.admin_passkeys", "insert into public.admin_codes select * from public.admin_codes",
      "update public.admin_codes set expires_at = now()",
      "update public.admin_codes set code_hash = code_hash", "update public.admin_sessions set expires_at = now()", "update public.admin_challenges set challenge = challenge",
      "update public.admin_audit set event = event", "select 1 from public.admin_limits",
    ]) await expect(as("service_role", sql), sql).rejects.toThrow(/permission denied/);
  });

  it("caps every lifetime by its own clock", async () => {
    await seed();
    const code = (kind: string, created: string, expires: string) =>
      pg.sql(`insert into public.admin_codes (id, kind, person_id, code_hash, created_at, expires_at) values ('${randomUUID()}', '${kind}', '${person}', '${randomUUID().replaceAll("-", "").repeat(2)}', ${created}, ${expires})`);
    await code("setup", "now()", "now() + interval '15 minutes'");
    await expect(code("setup", "now()", "now() + interval '1 day'")).rejects.toThrow(/check constraint/);
    await expect(code("setup", "now() + interval '1 day'", "now() + interval '1 day'")).rejects.toThrow(/check constraint/);
    await expect(code("recovery", "now()", "now() + interval '1 day'")).rejects.toThrow(/check constraint/);
    const open = (hours: number) => as("service_role", `insert into public.admin_sessions (id, token_hash, person_id, passkey_id, idle_expires_at, expires_at) values ('${randomUUID()}', '${randomUUID().replaceAll("-", "").repeat(2)}', '${person}', '${phone}', now(), now() + interval '${hours} hours')`);
    await open(12);
    await expect(open(13)).rejects.toThrow(/check constraint/);
  });

  it("keeps a log without personal data that only grows, and drops lines after two years", async () => {
    for (const event of ["王小明", "export 0900000000", "ABC-123"]) await expect(as("service_role", `insert into public.admin_audit (event) values ('${event}')`)).rejects.toThrow(/check constraint/);
    await as("service_role", "insert into public.admin_audit (event, at) values ('customers.export', '2001-01-01')");
    expect(await pg.sql("select at > now() - interval '1 minute' from public.admin_audit where event = 'customers.export'")).toBe("t");
    await pg.sql("update public.admin_audit set at = now() - interval '700 days'");
    await as("service_role", "select public.admin_tidy()");
    expect(await pg.sql("select count(*) from public.admin_audit")).toBe("1");
    await pg.sql("update public.admin_audit set at = now() - interval '731 days'");
    await as("service_role", "select public.admin_tidy()");
    expect(await pg.sql("select count(*) from public.admin_audit")).toBe("0");
  });

  it("counts tries exactly when they come at once", async () => {
    const key = `code:${"a".repeat(64)}`;
    const tries = await Promise.all(Array.from({ length: 12 }, () => as("service_role", `select public.admin_limit('${key}', 8, 900)`)));
    expect(tries.filter((t) => t === "t")).toHaveLength(8);
    await pg.sql("update public.admin_limits set started_at = now() - interval '901 seconds'");
    expect(await as("service_role", `select public.admin_limit('${key}', 8, 900)`)).toBe("t");
  });
});

