// One contract, two backends: process memory, and the SQL of 005 and 010 on a
// throwaway local Postgres (unix socket only). The Postgres half is skipped
// when the server binaries are not installed.
import { execFile, execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bookingDays, bookingRef, PLACES_PER_SLOT } from "@/lib/booking";
import { memoryBookingStore, phoneKey, resetMemoryBookings, supabaseBookingStore, type BookingStore, type NewBooking } from "@/lib/booking/store";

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
const literal = (value: unknown) => (value === null ? "null" : `'${(typeof value === "object" ? JSON.stringify(value) : String(value)).replaceAll("'", "''")}'`);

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

  it("sells the second place once, to a new booking or to a move, whoever comes first", async () => {
    for (let round = 0; round < 3; round++) {
      await reset();
      const time = "10:00";
      const book = (patch: Partial<NewBooking>) => { const data = booking(patch); return store.create(data).then((r) => ({ ...r, tokenHash: data.tokenHash })); };
      expect((await book({ time })).result).toBe("created");
      const movers = await Promise.all(["11:00", "11:00", "13:30", "13:30"].map((from) => book({ time: from, date: dayB.isoDate })));
      expect(movers.map((m) => m.result)).toEqual(Array(4).fill("created"));
      // No capacity is given: this is the shop's real number.
      const outcomes = await Promise.all(movers.flatMap((m) => [
        store.reschedule(m.tokenHash, 1, dayA.isoDate, time).then((r) => r.result),
        book({ time }).then((r) => r.result),
      ]));
      expect(outcomes.filter((r) => r === "ok" || r === "created")).toHaveLength(1);
      expect(outcomes.filter((r) => r === "full")).toHaveLength(7);
      expect((await store.load(dayA.isoDate, dayA.isoDate))).toEqual([{ date: dayA.isoDate, time, held: PLACES_PER_SLOT }]);
    }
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

  const visitIds = (visits: { id: string }[]) => visits.map((v) => v.id).sort();

  it("keeps old records for good, and finds them although the working list has moved on", async () => {
    const { booking: b, tokenHash } = await create({ name: "測試甲" });
    await store.cancel(tokenHash);
    await store.act(b!.id, 2, "ack");
    expect((await store.list()).bookings).toHaveLength(1);
    await shift(b!.id, -4000);
    expect((await store.list()).bookings).toHaveLength(0);
    expect((await store.search("測試甲")).customers.map(visitIds)).toEqual([[b!.id]]);
  });

  it("finds a customer by name, phone, bike, brand or number, and shows every visit", async () => {
    const first = await create({ name: "Test Wang", phone: "0900-000-001", model: "Sample 125" });
    const second = await create({ name: "測試王", phone: "+886 900 000 001", model: "Other 150", brandId: "yamaha", time: "11:00" });
    const other = await create({ name: "測試李", phone: "0900000002", model: "Sample 125", time: "13:30" });
    const both = [first.booking!.id, second.booking!.id].sort();
    const find = async (q: string) => (await store.search(q)).customers.map(visitIds);
    for (const q of ["test wang", "TEST", "測試王", "0900000001", "0900-000-001", "0900 000 001", "+886900000001", "Other", "山葉", "yamaha", "ＴＥＳＴ",
      bookingRef(second.booking!.id), bookingRef(first.booking!.id).slice(4).toLowerCase(), "wang 001 sample"])
      expect(await find(q), q).toEqual([both]);
    expect((await find("sample")).flat().sort()).toEqual([...both, other.booking!.id].sort());
    // Every word must fit the same visit, and "%" or "_" are not wildcards.
    for (const q of ["", "   ", "%", "_", "wang other", "nobody", "0900000009", "'; drop table bookings;--"]) expect(await find(q), q).toEqual([]);
    expect(visitIds(await store.customer(second.booking!.id))).toEqual(both);
    expect(await store.customer(randomUUID())).toEqual([]);
  });

  it("says when there are more customers than it shows", async () => {
    const made = (n: number) => create({ phone: `09000001${String(n).padStart(2, "0")}` }, 99);
    await Promise.all(Array.from({ length: 20 }, (_, n) => made(n)));
    expect(await store.search("測試")).toMatchObject({ more: false, customers: { length: 20 } });
    await made(20);
    expect(await store.search("測試")).toMatchObject({ more: true, customers: { length: 20 } });
  });

  it("erases one customer completely, only as seen, and gives open places back", async () => {
    const a = await create({ note: "marker" }, 1);
    const b = await create({ time: "11:00", phone: "+886-900-000-000" });
    const other = await create({ time: "13:30", phone: "0900000009" });
    expect(await store.erase(a.booking!.id, 1)).toEqual({ result: "changed" });
    expect(await store.customer(a.booking!.id)).toHaveLength(2);
    expect(await store.erase(a.booking!.id, 2)).toEqual({ result: "ok", erased: 2 });
    expect(await store.erase(a.booking!.id, 2)).toEqual({ result: "not_found" });
    expect((await store.erase(randomUUID(), 0)).result).toBe("not_found");
    for (const gone of [a, b]) {
      expect(await store.view(gone.tokenHash)).toBeNull();
      expect(await store.customer(gone.booking!.id)).toEqual([]);
      expect((await store.act(gone.booking!.id, 2, "confirm")).result).toBe("not_found");
    }
    expect((await store.search("測試")).customers.map(visitIds)).toEqual([[other.booking!.id]]);
    expect(visitIds((await store.list()).bookings)).toEqual([other.booking!.id]);
    expect(await store.load(dayA.isoDate, dayA.isoDate)).toEqual([{ date: dayA.isoDate, time: "13:30", held: 1 }]);
  });

  it("corrects name and phone on every visit, only as seen, and leaves the rest alone", async () => {
    const a = await create({ note: "marker" });
    const b = await create({ time: "11:00", phone: "+886-900-000-000", name: "測試乙" });
    const other = await create({ time: "13:30", phone: "0900000009" });
    const to = { name: "測試'甲", phone: "0900-000-007" };
    for (const seen of [0, 1, 3]) expect(await store.correctCustomer(a.booking!.id, seen, to)).toEqual({ result: "changed" });
    expect((await store.customer(a.booking!.id)).map((v) => v.name).sort()).toEqual(["測試", "測試乙"].sort());
    expect(await store.correctCustomer(a.booking!.id, 2, to)).toEqual({ result: "ok" });
    const now = await store.customer(b.booking!.id);
    expect(visitIds(now)).toEqual([a.booking!.id, b.booking!.id].sort());
    // rev is the customer's own count: buttons already sent to LINE keep working.
    for (const v of now) expect(v).toMatchObject({ ...to, rev: 1, model: "Sample 125", status: "pending" });
    expect((await store.view(a.tokenHash))?.id).toBe(a.booking!.id);
    expect((await store.search("0900000000")).customers).toEqual([]);
    expect((await store.customer(other.booking!.id))[0]).toMatchObject({ name: "測試", phone: "0900000009" });
    // The same number in another spelling is no other customer.
    expect(await store.correctCustomer(a.booking!.id, 2, { ...to, phone: "+886 900 000 007" })).toEqual({ result: "ok" });
    expect((await store.correctCustomer(randomUUID(), 0, to)).result).toBe("not_found");
    await store.erase(other.booking!.id, 1);
    expect((await store.correctCustomer(other.booking!.id, 1, to)).result).toBe("not_found");
    expect((await store.correctVisit(other.booking!.id, 1, { model: "Sample", note: "" })).result).toBe("not_found");
  });

  it("joins two customers only after the shop agreed to exactly that", async () => {
    const mine = await create();
    await create({ time: "11:00", phone: "+886 900 000 009", name: "測試乙" });
    const to = { name: "測試甲", phone: "0900000009" };
    const id = mine.booking!.id;
    expect(await store.correctCustomer(id, 1, to)).toEqual({ result: "joins", others: 1, names: ["測試乙"] });
    expect((await store.customer(id))[0]).toMatchObject({ name: "測試", phone: "0900000000" });
    // One more visit arrived while the shop was reading the question.
    await create({ time: "13:30", phone: "0900000009", name: "測試乙" });
    expect(await store.correctCustomer(id, 1, to, 1)).toEqual({ result: "joins", others: 2, names: ["測試乙"] });
    expect(await store.customer(id)).toHaveLength(1);
    expect(await store.correctCustomer(id, 1, to, 2)).toEqual({ result: "ok" });
    // The other customer's visits keep their name.
    expect((await store.customer(id)).map((v) => v.name).sort()).toEqual(["測試乙", "測試乙", "測試甲"].sort());
  });

  it("corrects bike and note of one visit only", async () => {
    const a = await create({ note: "old" });
    const b = await create({ time: "11:00", note: "stays" });
    expect(await store.correctVisit(a.booking!.id, 1, { model: "Other 150", note: "" })).toEqual({ result: "changed" });
    expect(await store.correctVisit(a.booking!.id, 2, { model: "Other 150", note: "" })).toEqual({ result: "ok" });
    const all = await store.customer(a.booking!.id);
    expect(all.find((v) => v.id === a.booking!.id)).toMatchObject({ model: "Other 150", note: "", name: "測試", rev: 1 });
    expect(all.find((v) => v.id === b.booking!.id)).toMatchObject({ model: "Sample 125", note: "stays" });
  });

  it("lets only one of two corrections take the same number unasked", async () => {
    for (let round = 0; round < 3; round++) {
      await reset();
      const made = await Promise.all(["10:00", "11:00", "13:30"].map((time, n) => create({ time, phone: `090000000${n}` })));
      const results = await Promise.all(made.map((m) => store.correctCustomer(m.booking!.id, 1, { name: "測試甲", phone: "0900000009" })));
      expect(results.map((r) => r.result).sort()).toEqual(["joins", "joins", "ok"]);
    }
  });
}

describe("memory booking store", () => {
  contract(
    memoryBookingStore,
    async (id, days) => {
      const row = globalThis.__hfdBookings!.get(id)!;
      row.date = new Date(Date.parse(row.date) + days * 86_400_000).toISOString().slice(0, 10);
      if (row.closedAt) row.closedAt = new Date(Date.parse(row.closedAt) + days * 86_400_000).toISOString();
    },
    async () => resetMemoryBookings(),
  );
});

describe.skipIf(!bin)("005 and 010 on Postgres", () => {
  let carried = "";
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
    const now = (sql: string) => execFileSync(join(bin!, "psql"), psqlArgs(sql), { encoding: "utf8" }).trim();
    now(readFileSync("supabase/migrations/005_bookings.sql", "utf8"));
    // A booking from before 010 must be findable after it.
    now(`select public.booking_create('${hash()}', '${dayA.isoDate}', '10:00', 'maintenance', 'sym', 'Sample', '', 'Before', '+886 900-000-000', 'test', 2)`);
    now(readFileSync("supabase/migrations/010_booking_records.sql", "utf8"));
    carried = now(`select public.booking_search('[{"text": "0900000000", "brands": []}]')`);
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
    async (id, days) => void (await psql(`update public.bookings set slot_date = slot_date + ${days}, closed_at = closed_at + interval '${days} days' where id = '${id}'`)),
    async () => void (await psql("truncate public.bookings")),
  );

  it("waits for an uncommitted request before counting places, also for the second one", async () => {
    await psql("truncate public.bookings");
    const call = (time: string) => `select public.booking_create(p_token_hash := '${hash()}', p_date := '${dayA.isoDate}', p_time := '${time}',
      p_service_id := 'maintenance', p_brand_id := 'sym', p_model := 'Sample', p_note := '', p_name := 'Test', p_phone := '0900000000',
      p_consent_version := 'test', p_capacity := ${PLACES_PER_SLOT})->>'result'`;
    expect(await psql(call("16:00"))).toBe("created");
    const slow = psql(`begin; ${call("16:00")}; select pg_sleep(0.8); commit;`);
    await new Promise((done) => setTimeout(done, 300));
    const start = Date.now();
    expect(await psql(call("16:00"))).toBe("full");
    expect(Date.now() - start).toBeGreaterThan(200);
    expect(await slow).toContain("created");
  });

  it("denies anon and authenticated every read, write and function", async () => {
    const functions = (await psql("select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'booking%'")).split("\n");
    expect(functions.length).toBeGreaterThanOrEqual(18);
    expect(await psql("select relrowsecurity from pg_class where oid = 'public.bookings'::regclass")).toBe("t");
    for (const role of ["anon", "authenticated"]) {
      for (const sql of ["select * from public.bookings", "insert into public.bookings default values", "update public.bookings set rev = 2", "delete from public.bookings", "select public.booking_admin_list()", "select public.booking_search('[]')"])
        await expect(psql(`set role ${role}; ${sql}`), `${role}: ${sql}`).rejects.toThrow(/permission denied/);
      for (const f of functions) expect(await psql(`select has_function_privilege('${role}', '${f}', 'execute')`), `${role} ${f}`).toBe("f");
    }
    // Even if a grant is added by mistake, row security still hides every row.
    await psql(`grant select on public.bookings to anon`);
    await supabaseBookingStore("http://127.0.0.1:9", "x", postgrest as typeof fetch).create(booking(), 9);
    expect(await psql("set role anon; select count(*) from public.bookings")).toBe("0");
    await psql(`revoke select on public.bookings from anon`);
  });

  /** Starts `second` while `first` has done its work but not committed it. */
  const overlap = async (first: string, second: string) => {
    const slow = psql(`begin; ${first}; select pg_sleep(0.5); commit;`);
    await expect.poll(() => psql("select count(*) from pg_stat_activity where wait_event = 'PgSleep'"), { interval: 20, timeout: 5000 }).toBe("1");
    const start = Date.now();
    const answer = await psql(second);
    expect(Date.now() - start).toBeGreaterThan(200);
    await slow;
    return answer;
  };
  const made = async (time: string, phone: string) => (await supabaseBookingStore("http://127.0.0.1:9", "x", postgrest as typeof fetch).create(booking({ time, phone }))).booking!.id;
  const correct = (id: string, phone: string) => `select public.booking_correct_customer('${id}', 1, 'Test', '${phone}', null)->>'result'`;

  it("makes a correction wait for another one that touches the same number", async () => {
    await psql("truncate public.bookings");
    const [a, b] = [await made("10:00", "0900000001"), await made("11:00", "0900000002")];
    expect(await overlap(correct(a, "0900000009"), correct(b, "+886900000009"))).toBe("joins");
    // The number is being given up: free as soon as that is certain.
    expect(await overlap(correct(a, "0900000001"), correct(b, "0900000009"))).toBe("ok");
  }, 20_000);

  it("changes nothing when the customer was corrected or erased a moment ago", async () => {
    await psql("truncate public.bookings");
    const a = await made("10:00", "0900000001");
    const erase = `select public.booking_erase('${a}', 1)->>'result'`;
    expect(await overlap(correct(a, "0900000002"), erase)).toBe("changed");
    expect(await overlap(correct(a, "0900000003"), correct(a, "0900000004"))).toBe("changed");
    expect(await overlap(correct(a, "0900000004"), `select public.booking_correct_visit('${a}', 1, 'New', '')->>'result'`)).toBe("changed");
    expect(await overlap(erase, correct(a, "0900000005"))).toBe("changed");
    expect(await psql(`select name || phone || model from public.bookings where id = '${a}'`)).toBe("");
  }, 20_000);

  it("leaves nothing personal in any column after erasing", async () => {
    await psql("truncate public.bookings");
    const store = supabaseBookingStore("http://127.0.0.1:9", "x", postgrest as typeof fetch);
    const { booking: b } = await store.create(booking({ note: "marker" }));
    await store.erase(b!.id, 1);
    expect(await psql("select row_to_json(b) from public.bookings b")).not.toMatch(/測試|900000000|Sample|marker|[0-9a-f]{64}/);
  });

  it("has no way left to erase by age, and the server may not delete rows", async () => {
    expect(await psql("select count(*) from pg_proc where proname = 'booking_purge'")).toBe("0");
    await expect(psql("set role service_role; delete from public.bookings")).rejects.toThrow(/permission denied/);
  });

  it("finds bookings made before 010 was applied", () => {
    expect(JSON.parse(carried)).toMatchObject([[{ name: "Before", phone: "+886 900-000-000" }]]);
  });

  it("spells a phone number the same way as the server code", async () => {
    for (const phone of ["0900-000-000", "+886 900 000 000", "886900000000", "+886 (0)900 000 000", "002886900000000", "(02) 0000-0000", "+886 2 0000 0000", "+886 37 000 000", "02-00000000#12", "88600000", "+81 90 0000 0000"])
      expect(await psql(`select public.booking_phone_key('${phone}')`), phone).toBe(phoneKey(phone));
    expect(phoneKey("+886 (0)900 000 000")).toBe("0900000000");
    expect(phoneKey("+886 2 0000 0000")).toBe("0200000000");
  });
});
