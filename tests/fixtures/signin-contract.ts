// The whole sign-in through its API routes, on 008_admin_signin.sql in a throwaway Postgres.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as access, POST as accessAct } from "@/app/api/admin/access/route";
import { POST as enrolAct } from "@/app/api/admin/enrol/route";
import { GET as session, POST as sessionAct } from "@/app/api/admin/session/route";
import { makeCode } from "@/lib/admin/codes";
import { setupCode } from "@/lib/admin/setup";
import { audit, codes, passkeys, sessions } from "@/lib/admin/tables";
import { forAdmin } from "@/lib/journal/admin-http";
import { resetMemoryTables } from "@/lib/store/table";
import { SoftPasskey } from "./passkey";
import type { LocalPostgres } from "./postgres";

const ORIGIN = "http://localhost:3231";
export const TABLES = "admin_audit, admin_challenges, admin_codes, admin_limits, admin_sessions, admin_passkeys, admin_people";
const MINUTE = 60_000;
type Json = Record<string, never> & { options: never; error?: string; code?: string };

/** A browser: keeps its cookies, sends them back. */
class Browser {
  jar = new Map<string, string>();
  key: SoftPasskey | null = null;
  constructor(readonly address = randomUUID(), readonly agent = "Mozilla/5.0 (iPhone)") {}
  async send(route: (r: Request) => Promise<Response>, body?: unknown, headers: Record<string, string> = {}) {
    const res = await route(new Request(`${ORIGIN}/api/admin/x`, {
      method: body === undefined ? "GET" : "POST", body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        host: "localhost:3231", "x-forwarded-for": this.address, "user-agent": this.agent, cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(body === undefined ? {} : { origin: ORIGIN, "content-type": "application/json" }), ...headers,
      },
    }));
    for (const line of res.headers.getSetCookie()) {
      const [, k, v] = /^([^=]+)=([^;]*)/.exec(line)!;
      if (/Max-Age=0/.test(line)) this.jar.delete(k);
      else this.jar.set(k, v);
    }
    return { status: res.status, data: (await res.json()) as Json, cookies: res.headers.getSetCookie() };
  }
  async signIn(key: SoftPasskey, twist = {}, fresh = false) {
    const { data } = await this.send(sessionAct, { action: "begin", fresh });
    this.key ??= key;
    return this.send(sessionAct, { action: "finish", fresh, answer: key.get(data.options, twist) });
  }
  async enrol(key: SoftPasskey, code: string, twist = {}) {
    const { status, data } = await this.send(enrolAct, { action: "begin", code });
    return status === 200 ? this.send(enrolAct, { action: "finish", answer: key.create(data.options, twist) }) : { status, data };
  }
  /** The first half of a change to who may sign in: what the phone must sign. */
  ask = async (action: string, more = {}) => (await this.send(accessAct, { action, ...more })).data;
  /** A change with its own passkey check, as the page does it. */
  async act(action: string, more = {}) {
    const first = await this.send(accessAct, { action, ...more });
    return first.data.code === "confirm_passkey" ? this.send(accessAct, { action, ...more, answer: this.key!.get(first.data.options) }) : first;
  }
}

/** Somebody new, with a setup code. */
async function newcomer(name: string) {
  const id = randomUUID();
  return { id, code: (await makeCode("setup", { id, add: name }, null))! };
}
/** Someone set up with the command, signed in on their phone. */
async function owner(name = "甲") {
  const { id, code } = await newcomer(name);
  const phone = new Browser();
  const key = new SoftPasskey();
  expect((await phone.enrol(key, code)).status).toBe(200);
  expect((await phone.signIn(key)).status).toBe(200);
  return { id, phone, key };
}
const events = async () => (await audit.find({}, { order: "at" })).map((l) => l.event);

/** `pg`: a started Postgres with 008_admin_signin.sql. */
function cleanDesk(pg: LocalPostgres) {
  beforeEach(async () => {
    resetMemoryTables();
    await pg.sql(`truncate ${TABLES.split(", ").map((t) => `public.${t}`).join(", ")}`);
    const env = { ADMIN_RP_ID: "localhost", ADMIN_ORIGIN: ORIGIN, SUPABASE_URL: "http://pg.test", SUPABASE_SERVICE_ROLE_KEY: "local", LINE_CHANNEL_ACCESS_TOKEN: "" };
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    vi.stubGlobal("fetch", pg.fetch);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
}

/** Codes, passkeys, challenges and fresh checks. */
export function signInContract(pg: LocalPostgres) {
  cleanDesk(pg);

  it("a setup code enrols one phone, which then signs in by itself", async () => {
    const { code } = await newcomer("甲");
    const phone = new Browser(), key = new SoftPasskey();
    const { data } = await phone.send(enrolAct, { action: "begin", code: code.toLowerCase().replaceAll("-", " ") });
    expect(data).toMatchObject({ person: "甲", options: { rp: { id: "localhost" }, authenticatorSelection: { residentKey: "required", userVerification: "required" } } });
    const done = await phone.send(enrolAct, { action: "finish", answer: key.create(data.options) });
    expect(done.status).toBe(200);
    expect(done.cookies.join()).not.toContain("hfd-admin=");
    expect((await phone.send(session)).data).toMatchObject({ signedIn: false, mode: "passkey" });
    const signedIn = await phone.signIn(key);
    expect(signedIn.cookies.find((c) => c.startsWith("__Host-hfd-admin="))).toMatch(/; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+; Secure$/);
    expect((await phone.send(session)).data).toMatchObject({ signedIn: true, person: "甲", device: "iPhone" });
    expect(await events()).toEqual(["passkey.added_by_setup", "session.sign_in"]);
    expect((await passkeys.find({}))[0].transports).toEqual(["internal"]);
    // The code is spent.
    expect((await new Browser().enrol(new SoftPasskey(), code)).status).toBe(401);
  });

  it("the setup command brings back someone who lost everything, and the others see it", async () => {
    const { phone, id } = await owner();
    const { link, code, known } = await setupCode(" 甲 ");
    expect([known, link]).toEqual([true, `${ORIGIN}/admin/join#${code}`]);
    const spare = new Browser(), key = new SoftPasskey();
    expect((await spare.enrol(key, code)).status).toBe(200);
    expect((await spare.signIn(key)).status).toBe(200);
    const { people: list, log } = (await phone.send(access)).data as unknown as { people: { id: string; devices: { addedBy: string; isNew: boolean }[] }[]; log: { event: string }[] };
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(id);
    expect(list[0].devices.filter((d) => d.isNew).map((d) => d.addedBy)).toEqual(["setup"]);
    expect(log.map((l) => l.event)).toEqual(expect.arrayContaining(["code.setup", "passkey.added_by_setup"]));
    expect((await setupCode("乙")).known).toBe(false);
    await expect(setupCode("  ")).rejects.toThrow();
    vi.stubEnv("ADMIN_RP_ID", "shop.test");
    await expect(setupCode("甲")).rejects.toThrow(/ADMIN_RP_ID/);
  });

  it("the line in docs/security.md against a thief who keeps turning phones off", async () => {
    const lines = readFileSync("docs/security.md", "utf8").match(/^`update public\.admin_passkeys .*;`$/gm);
    expect(lines).toHaveLength(1);
    const thief = await owner("甲");
    const [invite, paper] = [(await thief.phone.act("invite", { name: "乙" })).data, (await thief.phone.act("recovery")).data] as { code?: string; codes?: string[] }[];
    expect([invite.code, paper.codes?.[0]]).toEqual([expect.any(String), expect.any(String)]);
    await pg.sql(lines![0].slice(1, -1));
    // Out at once, with every code made on the phone, and back in with nothing.
    expect((await thief.phone.send(access)).status).toBe(401);
    expect((await thief.phone.signIn(thief.key)).status).not.toBe(200);
    for (const code of [invite.code!, paper.codes![0]]) expect((await new Browser().enrol(new SoftPasskey(), code)).status).toBe(401);
    const { code, known } = await setupCode("甲");
    expect(known).toBe(true);
    const mine = new Browser(), key = new SoftPasskey();
    expect((await mine.enrol(key, code)).status).toBe(200);
    expect((await mine.signIn(key)).status).toBe(200);
    expect((await mine.send(access)).status).toBe(200);
  });

  it("the public site can move to another address without anybody joining again", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.vercel.test");
    const { phone, key } = await owner();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.shop.test");
    expect((await phone.send(access)).status).toBe(200);
    expect((await new Browser().signIn(key)).status).toBe(200);
    // The desk's own host is what the passkeys belong to: moving that ends them.
    vi.stubEnv("ADMIN_RP_ID", "desk.localhost");
    vi.stubEnv("ADMIN_ORIGIN", "http://desk.localhost:3231");
    const moved = new Browser(), there = { host: "desk.localhost:3231", origin: "http://desk.localhost:3231" };
    const { data } = await moved.send(sessionAct, { action: "begin" }, there);
    expect((await moved.send(sessionAct, { action: "finish", answer: key.get(data.options, { origin: there.origin }) }, there)).status).toBe(401);
    expect((await moved.send(sessionAct, { action: "finish", answer: key.get(data.options, { origin: there.origin, rpId: "desk.localhost" }) }, there)).status).toBe(401);
  });

  it("a code used on two phones at once lets one in", async () => {
    const { code } = await newcomer("甲");
    const results = await Promise.all(Array.from({ length: 5 }, () => new Browser().enrol(new SoftPasskey(), code)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 401, 401, 401, 401]);
    expect(await passkeys.find({})).toHaveLength(1);
  });

  it("a cancelled try does not cost the code, and the code runs out by itself", async () => {
    const { id, code } = await newcomer("甲");
    const phone = new Browser();
    await phone.send(enrolAct, { action: "begin", code });
    expect((await phone.enrol(new SoftPasskey(), code, { verified: false })).status).toBe(401);
    expect((await phone.enrol(new SoftPasskey(), code, { origin: "https://evil.test" })).status).toBe(401);
    expect((await phone.enrol(new SoftPasskey(), code, { crossOrigin: true })).status).toBe(401);
    expect((await phone.enrol(new SoftPasskey(), code)).status).toBe(200);
    const late = (await makeCode("setup", { id }, null))!;
    await pg.sql("update public.admin_codes set expires_at = now() - interval '1 second' where used_at is null");
    expect((await new Browser().enrol(new SoftPasskey(), late)).status).toBe(401);
  });

  it("refuses another site, another domain, a copy, a stolen answer and a phone that did not ask for a face", async () => {
    const { phone, key, id } = await owner();
    const other = new SoftPasskey();
    for (const twist of [
      { origin: "https://localhost.evil.test" }, { origin: "http://localhost:9999" }, { rpId: "evil.test" }, { verified: false }, { key: other }, { type: "webauthn.create" },
      { challenge: Buffer.from("x".repeat(32)).toString("base64url") }, { crossOrigin: true }, { userHandle: "AAAA" },
    ]) {
      const { status, data, cookies } = await new Browser().signIn(key, twist);
      expect([status, data], JSON.stringify(Object.keys(twist))).toEqual([401, { error: "refused" }]);
      expect(cookies.join()).not.toContain("hfd-admin=");
    }
    // A passkey the shop does not know gets the same answer.
    expect(await new Browser().signIn(other)).toMatchObject({ status: 401, data: { error: "refused" } });
    expect((await phone.send(session)).data).toMatchObject({ signedIn: true });
    expect((await audit.find({ event: "passkey.refused" })).every((l) => l.person_id === id)).toBe(true);
  });

  it("a challenge works once, in the browser that asked, for five minutes", async () => {
    const { key } = await owner();
    const a = new Browser(), b = new Browser();
    const { data } = await a.send(sessionAct, { action: "begin" });
    const answer = key.get(data.options);
    const mark = new Map(a.jar);
    await b.send(sessionAct, { action: "begin" });
    expect((await b.send(sessionAct, { action: "finish", answer })).status).toBe(401);
    expect((await a.send(sessionAct, { action: "finish", answer })).status).toBe(200);
    const again = new Browser();
    again.jar = mark;
    expect((await again.send(sessionAct, { action: "finish", answer })).status).toBe(401);
    // Five at once with one answer: one session.
    const c = new Browser();
    const asked = await c.send(sessionAct, { action: "begin" });
    const five = await Promise.all(Array.from({ length: 5 }, () => { const x = new Browser(); x.jar = new Map(c.jar); return x.send(sessionAct, { action: "finish", answer: key.get(asked.data.options) }); }));
    expect(five.filter((r) => r.status === 200)).toHaveLength(1);
    const late = new Browser();
    const { data: old } = await late.send(sessionAct, { action: "begin" });
    await pg.sql("update public.admin_challenges set expires_at = now() - interval '1 second' where used_at is null");
    expect((await late.send(sessionAct, { action: "finish", answer: key.get(old.options) })).status).toBe(401);
  });

  it("takes a count that stays at 0, and refuses one that goes back", async () => {
    const phone = new Browser(), key = new SoftPasskey(ORIGIN, "localhost", true);
    await phone.enrol(key, (await newcomer("甲")).code);
    expect((await phone.signIn(key)).status).toBe(200);
    expect((await phone.signIn(key)).status).toBe(200);
    expect((await phone.signIn(key, { count: 2 })).status).toBe(401);
    expect((await phone.signIn(key, { count: 0 })).status).toBe(401);
    expect((await phone.signIn(key)).status).toBe(200);
  });

  it("a protected action wants the same phone again within five minutes", async () => {
    const { phone, key, id } = await owner();
    const colleague = await owner("乙");
    const ask = () => phone.send((r) => forAdmin(r, async (who) => ({ name: who.person.name }), { fresh: true, log: "customers.export" }));
    expect((await ask()).data).toEqual({ name: "甲" });
    await sessions.update({ person_id: id }, { fresh_at: new Date(Date.now() - 6 * MINUTE).toISOString() });
    expect(await ask()).toMatchObject({ status: 403, data: { code: "fresh_passkey" } });
    expect((await phone.signIn(colleague.key, {}, true)).status).toBe(401);
    expect(await ask()).toMatchObject({ status: 403 });
    // An answer given for signing in does not count as a fresh check.
    const { data } = await phone.send(sessionAct, { action: "begin" });
    expect((await phone.send(sessionAct, { action: "finish", fresh: true, answer: key.get(data.options) })).status).toBe(401);
    expect((await phone.signIn(key, {}, true)).status).toBe(200);
    expect((await ask()).status).toBe(200);
    expect((await new Browser().send(sessionAct, { action: "begin", fresh: true })).status).toBe(401);
  });
}

/** Phones, people, recovery and limits. */
export function accessContract(pg: LocalPostgres) {
  cleanDesk(pg);

  it("lists phones, adds one, signs one out and turns one off", async () => {
    const { phone, id } = await owner();
    const made = await phone.act("invite", { name: "乙" });
    expect(made.data).toMatchObject({ person: "乙", minutes: 15, link: expect.stringMatching(/^http:\/\/localhost:3231\/admin\/join#[2-9A-Z-]{24}$/) });
    const second = new Browser(randomUUID(), "Mozilla/5.0 (Linux; Android 16)"), key = new SoftPasskey();
    expect((await second.enrol(key, made.data.code!)).status).toBe(200);
    expect((await second.signIn(key)).status).toBe(200);
    const list = (await phone.send(access)).data as unknown as { me: string; people: { name: string; devices: { id: string; name: string; isNew: boolean; sessions: unknown[] }[] }[]; log: { event: string }[] };
    expect(list.me).toBe(id);
    const [other] = list.people.find((p) => p.name === "乙")!.devices;
    expect(other).toMatchObject({ name: "Android 手機", isNew: true, sessions: [{ browser: "Android 手機", current: false }] });
    expect(list.log.map((l) => l.event)).toEqual(expect.arrayContaining(["passkey.added_by_invite", "code.invite", "person.add"]));

    expect((await phone.act("sign_out", { id: other.id })).status).toBe(200);
    expect((await second.send(access)).status).toBe(401);
    expect((await second.signIn(key)).status).toBe(200);
    // A code made on a phone dies with the phone.
    const byOther = (await second.act("invite", { name: "丙" })).data.code!;
    expect((await phone.act("disable", { id: other.id })).status).toBe(200);
    expect((await second.send(access)).status).toBe(401);
    expect((await second.signIn(key)).status).toBe(401);
    expect((await new Browser().enrol(new SoftPasskey(), byOther)).status).toBe(401);
    // Never the last one that works. A phone from the old domain does not count.
    await pg.sql(`insert into public.admin_passkeys (id, person_id, credential_id, public_key, rp_id, name, added_by) values (gen_random_uuid(), '${id}', '${"o".repeat(43)}', '${"k".repeat(100)}', 'old.test', '舊手機', 'setup')`);
    const mine = (await passkeys.find({ person_id: id, rp_id: "localhost" }))[0].id;
    expect((await phone.act("disable", { id: mine })).status).toBe(409);
    expect((await phone.act("remove_person", { id })).status).toBe(409);
  });

  it("removing a person closes everything of theirs", async () => {
    const { phone } = await owner();
    const helper = await owner("乙");
    const sheet = (await helper.phone.act("recovery")).data.codes as unknown as string[];
    expect((await phone.act("remove_person", { id: helper.id })).status).toBe(200);
    expect((await helper.phone.send(access)).status).toBe(401);
    expect((await helper.phone.signIn(helper.key)).status).toBe(401);
    expect((await new Browser().enrol(new SoftPasskey(), sheet[0])).status).toBe(401);
  });

  it("a recovery code adds a phone once, does not sign in, and a new sheet ends the old one", async () => {
    const { phone, id } = await owner();
    const sheet = (await phone.act("recovery")).data.codes as unknown as string[];
    expect(sheet).toHaveLength(8);
    const stored = JSON.stringify(await codes.find({}));
    for (const code of sheet) expect(stored).not.toContain(code.replaceAll("-", "").slice(4));
    const fresh = new Browser(), key = new SoftPasskey();
    const { cookies = [] } = (await fresh.enrol(key, sheet[0])) as { cookies?: string[] };
    expect(cookies.join()).not.toContain("hfd-admin=");
    expect((await fresh.send(access)).status).toBe(401);
    expect((await fresh.signIn(key)).status).toBe(200);
    expect((await passkeys.find({ added_by: "recovery" }))[0].person_id).toBe(id);
    expect((await new Browser().enrol(new SoftPasskey(), sheet[0])).status).toBe(401);
    // Right first letters, wrong rest.
    expect((await new Browser().enrol(new SoftPasskey(), sheet[1].slice(0, 20) + "2222")).status).toBe(401);
    const next = (await phone.act("recovery")).data.codes as unknown as string[];
    expect((await new Browser().enrol(new SoftPasskey(), sheet[1])).status).toBe(401);
    expect((await new Browser().enrol(new SoftPasskey(), next[1])).status).toBe(200);
  }, 20_000);

  it("a stranger runs out of tries, and the owner does not", async () => {
    const { phone, key } = await owner();
    const stranger = new Browser(phone.address);
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) statuses.push((await stranger.send(enrolAct, { action: "begin", code: "2222-2222-2222-2222-2222" })).status);
    expect(statuses).toEqual([...Array(7).fill(401), 429, 429, 429].slice(0, 10));
    for (let i = 0; i < 45; i++) await stranger.send(sessionAct, { action: "begin" });
    expect((await stranger.send(sessionAct, { action: "begin" })).status).toBe(429);
    // Same address, but a browser that has signed in before: after its session ran out, after 登出, and after being signed out from the list.
    const back = async () => {
      expect((await phone.send(session)).data).toMatchObject({ signedIn: false });
      expect((await phone.signIn(key)).status).toBe(200);
    };
    await sessions.update({}, { idle_expires_at: new Date(Date.now() - MINUTE).toISOString() });
    await back();
    await phone.send(sessionAct, { action: "logout" });
    await back();
    await sessions.update({}, { revoked_at: new Date().toISOString() });
    await back();
    // The mark opens nothing, and nobody can make one up or change one.
    const mark = phone.jar.get("__Host-hfd-known")!;
    for (const made of ["A".repeat(43), `${mark.slice(0, -1)}${mark.endsWith("A") ? "B" : "A"}`]) {
      stranger.jar.set("__Host-hfd-known", made);
      expect((await stranger.send(sessionAct, { action: "begin" })).status).toBe(429);
    }
    stranger.jar.set("__Host-hfd-known", mark);
    expect((await stranger.send(access)).status).toBe(401);
  }, 30_000);

  it("wants the desk's own origin on every change", async () => {
    const { phone } = await owner();
    for (const origin of ["https://evil.test", "http://localhost:9999", "null"]) {
      expect((await phone.send(accessAct, { action: "recovery" }, { origin })).status).toBe(403);
      expect((await phone.send(sessionAct, { action: "begin" }, { origin })).status).toBe(403);
      expect((await phone.send(enrolAct, { action: "begin", code: "x" }, { origin })).status).toBe(403);
    }
  });

  // ---- What the reviews got through with (docs/security.md, 給開發者) ----

  it("a change to who may sign in wants its own passkey check, for that change only, once", async () => {
    const { phone, key, id } = await owner();
    const { key: otherKey } = await owner("乙");
    // Signed in a moment ago, and that is not enough.
    for (const [action, more] of [["invite", { name: "丙" }], ["invite", { id }], ["recovery", {}], ["disable", { id: randomUUID() }], ["remove_person", { id: randomUUID() }]] as const)
      expect(await phone.send(accessAct, { action, ...more }), action).toMatchObject({ status: 403, data: { code: "confirm_passkey", options: { userVerification: "required" } } });
    expect(await codes.find({ kind: { in: ["invite", "recovery"] } })).toEqual([]);
    expect((await events()).filter((e) => /^(code\.invite|code\.recovery|person|passkey\.disable)/.test(e))).toEqual([]);

    // Asked for one name, used for another name, another action, a fresh check, a sign-in, by another phone, or twice.
    const answer = async (more = { name: "丙" }) => key.get((await phone.ask("invite", more)).options);
    expect((await phone.send(accessAct, { action: "invite", name: "丁", answer: await answer() })).status).toBe(403);
    expect((await phone.send(accessAct, { action: "recovery", answer: await answer() })).status).toBe(403);
    expect((await phone.send(sessionAct, { action: "finish", fresh: true, answer: await answer() })).status).toBe(401);
    expect((await phone.send(sessionAct, { action: "finish", answer: await answer() })).status).toBe(401);
    expect((await phone.send(accessAct, { action: "invite", name: "丙", answer: otherKey.get((await phone.ask("invite", { name: "丙" })).options) })).status).toBe(403);
    expect((await phone.send(accessAct, { action: "invite", name: "丙", answer: key.get((await phone.ask("invite", { name: "丙" })).options, { verified: false }) })).status).toBe(403);
    // Nor does a fresh check or a sign-in count as one.
    const { data: fresh } = await phone.send(sessionAct, { action: "begin", fresh: true });
    expect((await phone.send(accessAct, { action: "invite", name: "丙", answer: key.get(fresh.options) })).status).toBe(403);
    expect(await codes.find({ kind: "invite" })).toEqual([]);
    const good = await answer();
    const mark = new Map(phone.jar);
    expect((await phone.send(accessAct, { action: "invite", name: "丙", answer: good })).status).toBe(200);
    phone.jar = mark;
    expect((await phone.send(accessAct, { action: "invite", name: "丙", answer: good })).status).toBe(403);
    expect(await codes.find({ kind: "invite" })).toHaveLength(1);
  }, 60_000);

  it("no code outlives the phone it was made on, however the requests interleave", async () => {
    const { phone } = await owner();
    for (let round = 0; round < 3; round++) {
      const thief = await owner(`賊${round}`);
      const [stolen] = await passkeys.find({ person_id: thief.id });
      // Each asks first, so that what follows really overlaps.
      const asks = await Promise.all(["recovery", "invite", "recovery", "invite"].map(async (action) => {
        const tab = new Browser(thief.phone.address);
        tab.jar = new Map(thief.phone.jar);
        const more = action === "invite" ? { id: thief.id } : {};
        const answer = thief.key.get((await tab.ask(action, more)).options);
        return () => tab.send(accessAct, { action, ...more, answer });
      }));
      const off = await phone.ask("disable", { id: stolen.id });
      const [, ...made] = await Promise.all([
        new Promise((r) => setTimeout(r, round * 150)).then(() => phone.send(accessAct, { action: "disable", id: stolen.id, answer: phone.key!.get(off.options) })).then((res) => expect(res.status).toBe(200)),
        ...asks.map((go) => go()),
      ]);
      expect(await codes.find({ made_by: stolen.id, used_at: null, revoked_at: null })).toEqual([]);
      for (const { data } of made)
        for (const code of [data.codes?.[0], data.code].filter((c): c is never => /^[2-9A-Z-]{24}$/.test(c ?? ""))) expect((await new Browser().enrol(new SoftPasskey(), code)).status).toBe(401);
    }
  }, 90_000);

  it("even a code left open by hand is refused, when asking and when joining", async () => {
    const { phone } = await owner();
    const helper = await owner("乙");
    const [made] = await passkeys.find({ person_id: helper.id });
    const { code } = (await helper.phone.act("invite", { id: helper.id })).data;
    const joining = new Browser(), key = new SoftPasskey();
    const { data } = await joining.send(enrolAct, { action: "begin", code });
    expect((await phone.act("disable", { id: made.id })).status).toBe(200);
    await pg.sql("update public.admin_codes set revoked_at = null");
    expect((await joining.send(enrolAct, { action: "finish", answer: key.create(data.options) })).status).toBe(401);
    expect((await new Browser().send(enrolAct, { action: "begin", code })).status).toBe(401);
    expect(await passkeys.find({ person_id: helper.id, revoked_at: null })).toEqual([]);
  }, 30_000);

  it("of several recovery sheets made at once, one works", async () => {
    const { phone, key } = await owner();
    const tabs = await Promise.all([1, 2, 3].map(async () => {
      const tab = new Browser(phone.address);
      tab.jar = new Map(phone.jar);
      const answer = key.get((await tab.ask("recovery")).options);
      return () => tab.send(accessAct, { action: "recovery", answer });
    }));
    const sheets = (await Promise.all(tabs.map((go) => go()))).map((r) => r.data.codes as unknown as string[]);
    expect(await codes.find({ kind: "recovery", used_at: null, revoked_at: null })).toHaveLength(8);
    const tried = await Promise.all(sheets.map(async ([code]) => (await new Browser().send(enrolAct, { action: "begin", code })).status));
    expect(tried.sort()).toEqual([200, 401, 401]);
  }, 30_000);

  it("two changes at once cannot leave the desk with nobody", async () => {
    // With a third phone somebody is always left, and still only the first of the two counts.
    for (const [action, on, others] of [["disable", "phone", 0], ["remove_person", "person", 0], ["disable", "phone", 1], ["remove_person", "person", 1]] as const) {
      await pg.sql(`truncate ${TABLES.split(", ").map((t) => `public.${t}`).join(", ")}`);
      const both = [await owner("甲"), await owner("乙")];
      if (others) await owner("丙");
      const targets = await Promise.all(both.map(async (o) => (on === "person" ? o.id : (await passkeys.find({ person_id: o.id }))[0].id)));
      const go = await Promise.all(both.map(async ({ phone, key }, i) => {
        const id = targets[1 - i];
        const answer = key.get((await phone.ask(action, { id })).options);
        return () => phone.send(accessAct, { action, id, answer });
      }));
      const results = await Promise.all(go.map((g) => g()));
      expect(results.filter((r) => r.status === 200), action).toHaveLength(1);
      expect(await passkeys.find({ revoked_at: null })).toHaveLength(1 + others);
    }
  }, 60_000);

  it("strangers' wrong codes are counted, not listed, and do not keep a refused passkey out of the log", async () => {
    const { phone, key, id } = await owner();
    await pg.sql("insert into public.admin_audit (event) select 'code.refused' from generate_series(1, 90)");
    const strangers = Array.from({ length: 5 }, () => new Browser());
    for (const s of strangers) for (let i = 0; i < 8; i++) await s.send(enrolAct, { action: "begin", code: "2222" });
    expect((await new Browser().signIn(key, { origin: "https://evil.test" })).status).toBe(401);
    await vi.waitFor(async () => expect((await events()).at(-1)).toBe("passkey.refused"));
    const { data } = await phone.send(access) as unknown as { data: { refusedCodes: number; log: { event: string }[] } };
    // 90 from before, and no more than the hour's 30.
    expect(data.refusedCodes).toBe(120);
    expect(data.log.map((l) => l.event).sort()).toEqual(["passkey.added_by_setup", "passkey.refused", "session.sign_in"]);
    expect((await audit.find({ event: "passkey.refused" }))[0].person_id).toBe(id);
  }, 60_000);

  it("the owners hear in LINE about a phone turned off and a person removed", async () => {
    const { phone } = await owner();
    const [one, two] = [await owner("乙"), await owner("丙")];
    vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "made-up");
    vi.stubEnv("LINE_OWNER_USER_IDS", "U-made-up");
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
      if (!String(url).startsWith("https://api.line.me/")) return pg.fetch(url, init);
      sent.push(String(init?.body));
      return Response.json({});
    });
    expect((await phone.act("disable", { id: (await passkeys.find({ person_id: one.id }))[0].id })).status).toBe(200);
    expect((await phone.act("remove_person", { id: two.id })).status).toBe(200);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[0]).toContain("一支手機被停用");
    expect(sent[1]).toContain("一個人被移除");
    // Where to look, and no name.
    for (const text of sent) expect(text).toMatch(/http:\/\/localhost:3231\/admin\/access/);
    expect(sent.join()).not.toMatch(/[甲乙丙]/);
  }, 30_000);
}
