// One contract, two backends: process memory, and 005_bookings.sql on a
// throwaway local Postgres (unix socket only). The Postgres half is skipped
// when the server binaries are not installed.
import { execFile, execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bookingDays } from "@/lib/booking";
import { memoryBookingStore, resetMemoryBookings, supabaseBookingStore, type BookingStore, type NewBooking } from "@/lib/booking/store";

const run = promisify(execFile);
const hash = () => randomBytes(32).toString("hex");
const [, dayA, dayB] = bookingDays(new Date());
const booking = (patch: Partial<NewBooking> = {}): NewBooking => ({
  tokenHash: hash(), date: dayA.isoDate, time: "10:00", serviceId: "maintenance", brandId: "sym",
  model: "Sample 125", note: "", name: "測試", phone: "0900000000", consentVersion: "test", ...patch,
});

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
const literal = (value: unknown) => (value === null ? "null" : `'${String(value).replaceAll("'", "''")}'`);

/** The slice of PostgREST that supabase-js rpc() uses, always as service_role. */
const postgrest = async (url: string | URL | Request, init?: RequestInit) => {
  const name = /\/rpc\/([a-z_]+)$/.exec(String(url))![1];
  const args = Object.entries(JSON.parse(String(init?.body ?? "{}"))).map(([k, v]) => `${k} := ${literal(v)}`);
  const out = await psql(`set role service_role; select to_jsonb(public.${name}(${args.join(", ")}))`);
  return new Response(out || "null", { headers: { "content-type": "application/json" } });
};

function contract(make: () => BookingStore, shift: (id: string, days: number) => Promise<void>, reset: () => Promise<void>) {
  let store: BookingStore;
  beforeEach(async () => {
    await reset();
    store = make();
  });
  const create = async (patch: Partial<NewBooking> = {}, capacity = 1) => {
    const data = booking(patch);
    const result = await store.create(data, capacity);
    return { ...result, tokenHash: data.tokenHash };
  };

  it("gives the last place to exactly one of many simultaneous requests", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => create({}, 2)));
    expect(results.filter((r) => r.result === "created")).toHaveLength(2);
    expect(results.filter((r) => r.result === "full")).toHaveLength(10);
    expect((await store.list()).bookings).toHaveLength(2);
    expect(await store.load(dayA.isoDate, dayB.isoDate)).toEqual([{ date: dayA.isoDate, time: "10:00", held: 2 }]);
  });

  it("returns the first booking when the same form is sent again", async () => {
    const tokenHash = hash();
    const results = await Promise.all(Array.from({ length: 5 }, () => create({ tokenHash })));
    expect(results.map((r) => r.result).sort()).toEqual(["created", "duplicate", "duplicate", "duplicate", "duplicate"]);
    expect(new Set(results.map((r) => r.booking?.id)).size).toBe(1);
    const moved = await create({ tokenHash, time: "11:00" });
    expect(moved).toMatchObject({ result: "duplicate", booking: { time: "10:00" } });
    expect((await store.list()).bookings).toHaveLength(1);
  });

  it("never returns contact details to the customer side", async () => {
    const { booking: created, tokenHash } = await create({ note: "note-marker" });
    for (const value of [created, await store.view(tokenHash)]) {
      expect(value).toMatchObject({ rev: 1, status: "pending", date: dayA.isoDate, time: "10:00" });
      expect(JSON.stringify(value)).not.toMatch(/測試|0900000000|Sample|note-marker/);
    }
    expect((await store.list()).bookings[0]).toMatchObject({ name: "測試", phone: "0900000000", model: "Sample 125", note: "note-marker", notified: false });
  });

  it("finds nothing for a wrong or expired token", async () => {
    const { booking: b, tokenHash } = await create();
    expect(await store.view(hash())).toBeNull();
    expect((await store.cancel(hash())).result).toBe("not_found");
    await shift(b!.id, -30);
    expect(await store.view(tokenHash)).toBeNull();
    expect((await store.cancel(tokenHash)).result).toBe("not_found");
    expect((await store.reschedule(tokenHash, 1, dayB.isoDate, "11:00", 1)).result).toBe("not_found");
  });

  it("runs confirm, reschedule, reconfirm and cancel, each once", async () => {
    const { booking: b, tokenHash } = await create();
    expect((await store.act(b!.id, 1, "confirm")).result).toBe("ok");
    expect((await store.act(b!.id, 1, "confirm")).result).toBe("unchanged");
    const moved = await store.reschedule(tokenHash, 1, dayB.isoDate, "11:00", 1);
    expect(moved).toMatchObject({ result: "ok", booking: { rev: 2, status: "pending", date: dayB.isoDate, time: "11:00" } });
    expect((await store.reschedule(tokenHash, 1, dayB.isoDate, "11:00", 1)).result).toBe("unchanged");
    expect((await store.reschedule(tokenHash, 1, dayB.isoDate, "13:30", 1)).result).toBe("stale");
    // A button from before the change must not confirm the new time.
    expect((await store.act(b!.id, 1, "confirm")).result).toBe("stale");
    expect((await store.act(b!.id, 2, "confirm")).booking?.status).toBe("confirmed");
    expect(await store.cancel(tokenHash)).toMatchObject({ result: "ok", booking: { status: "cancelled", rev: 3 } });
    expect((await store.cancel(tokenHash)).result).toBe("unchanged");
    expect((await store.reschedule(tokenHash, 3, dayB.isoDate, "13:30", 1)).result).toBe("closed");
    expect((await store.act(b!.id, 3, "confirm")).result).toBe("closed");
    expect(await store.load(dayA.isoDate, dayB.isoDate)).toEqual([]);
  });

  it("frees the place when the shop asks for another time, and refuses the same time again", async () => {
    const { booking: b, tokenHash } = await create();
    expect((await store.act(b!.id, 1, "request_reschedule")).booking?.status).toBe("reschedule_requested");
    expect((await store.act(b!.id, 1, "request_reschedule")).result).toBe("unchanged");
    expect((await store.act(b!.id, 1, "confirm")).result).toBe("closed");
    expect((await store.reschedule(tokenHash, 1, dayA.isoDate, "10:00", 1)).result).toBe("same_slot");
    expect((await create()).result).toBe("created");
    expect((await create({ time: "11:00" })).result).toBe("created");
    expect((await store.reschedule(tokenHash, 1, dayA.isoDate, "11:00", 1)).result).toBe("full");
    expect((await store.view(tokenHash))?.status).toBe("reschedule_requested");
  });

  it("does not let two customers move into the same last place", async () => {
    const both = await Promise.all([create({ time: "11:00" }), create({ time: "13:30" })]);
    const moves = await Promise.all(both.map((b) => store.reschedule(b.tokenHash, 1, dayB.isoDate, "10:00", 1)));
    expect(moves.map((m) => m.result).sort()).toEqual(["full", "ok"]);
  });

  it("records arrival only after confirmation and counts the week", async () => {
    const { booking: b } = await create();
    expect((await store.act(b!.id, 1, "complete")).result).toBe("closed");
    await store.act(b!.id, 1, "confirm");
    expect((await store.act(b!.id, 1, "complete")).booking?.status).toBe("completed");
    expect((await store.list()).week).toEqual({ received: 1, confirmed: 1, completed: 1 });
    expect((await store.act(randomUUID(), 1, "confirm")).result).toBe("not_found");
  });

  it("marks only the revision that was actually announced", async () => {
    const { booking: b, tokenHash } = await create();
    await store.reschedule(tokenHash, 1, dayB.isoDate, "10:00", 1);
    await store.markNotified(b!.id, 1);
    expect((await store.list()).bookings[0].notified).toBe(false);
    await store.markNotified(b!.id, 2);
    expect((await store.list()).bookings[0].notified).toBe(true);
    await store.cancel(tokenHash);
    expect((await store.list()).bookings[0].notified).toBe(false);
    expect((await store.act(b!.id, 3, "ack")).booking?.status).toBe("cancelled");
    expect((await store.list()).bookings[0].notified).toBe(true);
  });

  it("refuses customer changes after the appointment started", async () => {
    const { booking: b, tokenHash } = await create();
    await shift(b!.id, -5);
    expect((await store.view(tokenHash))?.status).toBe("pending");
    expect((await store.cancel(tokenHash)).result).toBe("closed");
    expect((await store.reschedule(tokenHash, 1, dayB.isoDate, "11:00", 1)).result).toBe("closed");
  });

  it("erases contact details and the link after the owner's number of days", async () => {
    const old = await create();
    const recent = await create({ time: "11:00" });
    await shift(old.booking!.id, -20);
    await store.cancel(recent.tokenHash);
    expect(await store.purge(30)).toBe(0);
    expect(await store.purge(10)).toBe(1);
    expect(await store.purge(10)).toBe(0);
    expect((await store.list()).bookings.map((b) => b.id)).toEqual([recent.booking!.id]);
    expect((await store.act(old.booking!.id, 1, "confirm")).result).toBe("not_found");
  });
}

describe("memory booking store", () => {
  contract(
    memoryBookingStore,
    async (id, days) => {
      const row = globalThis.__hfdBookings!.get(id)!;
      row.date = new Date(Date.parse(row.date) + days * 86_400_000).toISOString().slice(0, 10);
    },
    async () => resetMemoryBookings(),
  );
});

describe.skipIf(!bin)("005_bookings.sql on Postgres", () => {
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
    execFileSync(join(bin!, "psql"), psqlArgs(readFileSync("supabase/migrations/005_bookings.sql", "utf8")));
  }, 60_000);
  afterAll(() => {
    if (!dir) return;
    try {
      execFileSync(join(bin!, "pg_ctl"), ["-D", join(dir, "db"), "-m", "immediate", "-w", "stop"], { stdio: "ignore" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  contract(
    () => supabaseBookingStore("http://127.0.0.1:9", randomBytes(16).toString("hex"), postgrest as typeof fetch),
    async (id, days) => void (await psql(`update public.bookings set slot_date = slot_date + ${days} where id = '${id}'`)),
    async () => void (await psql("truncate public.bookings")),
  );

  it("waits for an uncommitted request before counting places", async () => {
    const call = (time: string) => `select public.booking_create(p_token_hash := '${hash()}', p_date := '${dayA.isoDate}', p_time := '${time}',
      p_service_id := 'maintenance', p_brand_id := 'sym', p_model := 'Sample', p_note := '', p_name := 'Test', p_phone := '0900000000',
      p_consent_version := 'test', p_capacity := 1)->>'result'`;
    const slow = psql(`begin; ${call("16:00")}; select pg_sleep(0.8); commit;`);
    await new Promise((done) => setTimeout(done, 300));
    const start = Date.now();
    expect(await psql(call("16:00"))).toBe("full");
    expect(Date.now() - start).toBeGreaterThan(200);
    expect(await slow).toContain("created");
  });

  it("denies anon and authenticated every read, write and function", async () => {
    const functions = (await psql("select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'booking%'")).split("\n");
    expect(functions.length).toBeGreaterThanOrEqual(9);
    expect(await psql("select relrowsecurity from pg_class where oid = 'public.bookings'::regclass")).toBe("t");
    for (const role of ["anon", "authenticated"]) {
      for (const sql of ["select * from public.bookings", "insert into public.bookings default values", "update public.bookings set rev = 2", "delete from public.bookings", "select public.booking_admin_list()"])
        await expect(psql(`set role ${role}; ${sql}`), `${role}: ${sql}`).rejects.toThrow(/permission denied/);
      for (const f of functions) expect(await psql(`select has_function_privilege('${role}', '${f}', 'execute')`), `${role} ${f}`).toBe("f");
    }
    // Even if a grant is added by mistake, row security still hides every row.
    await psql(`grant select on public.bookings to anon`);
    await supabaseBookingStore("http://127.0.0.1:9", "x", postgrest as typeof fetch).create(booking(), 9);
    expect(await psql("set role anon; select count(*) from public.bookings")).toBe("0");
    await psql(`revoke select on public.bookings from anon`);
  });

  it("clears every personal column when purging", async () => {
    await psql("truncate public.bookings");
    const store = supabaseBookingStore("http://127.0.0.1:9", "x", postgrest as typeof fetch);
    const { booking: b } = await store.create(booking({ note: "marker" }), 1);
    await psql(`update public.bookings set slot_date = slot_date - 20 where id = '${b!.id}'`);
    await store.purge(1);
    expect(await psql("select row_to_json(b) from public.bookings b")).not.toMatch(/測試|0900000000|Sample|marker|[0-9a-f]{64}/);
  });
});
