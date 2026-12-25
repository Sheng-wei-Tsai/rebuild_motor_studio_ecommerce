// Who may open the desk: the list on /admin/access and the changes made there.

import { randomUUID } from "node:crypto";
import { record } from "./audit";
import { CODE_MINUTES, makeCode, makeRecoveryCodes } from "./codes";
import { deskUrl, passkeyConfig } from "./config";
import { iso, type Admin } from "./sessions";
import { audit, codes, passkeys, people, sessions } from "./tables";
import { JournalError } from "@/lib/journal/types";
import { databaseCall } from "@/lib/store/table";

const NEWS_DAYS = 14;
const LOG_LINES = 60;
/** Strangers can make these lines. They are counted, so they cannot push the others off the page. */
const NOISE = "code.refused";

export type AccessData = Awaited<ReturnType<typeof accessList>>;

export async function accessList(who: Admin) {
  const now = iso(Date.now());
  const [everyone, phones, open, sheet, log, refused] = await Promise.all([
    people.find({ removed_at: null }),
    passkeys.find({}, { order: "created_at" }),
    sessions.find({ revoked_at: null, idle_expires_at: { gt: now }, expires_at: { gt: now } }, { order: "last_seen_at", ascending: false }),
    codes.find({ kind: "recovery", person_id: who.person.id, used_at: null, revoked_at: null }),
    audit.find({ event: { not: NOISE } }, { order: "at", ascending: false, limit: LOG_LINES }),
    audit.find({ event: NOISE, at: { gt: iso(Date.now() - 86_400_000) } }, { limit: 1000 }),
  ]);
  const active = phones.filter((p) => !p.revoked_at);
  const named = new Map(phones.map((p) => [p.id, p.name]));
  const people_ = new Map(everyone.map((p) => [p.id, p.name]));
  return {
    mode: who.mode,
    me: who.person.id,
    thisDevice: who.device.id,
    recoveryLeft: sheet.length,
    refusedCodes: refused.length,
    people: everyone.map((p) => ({
      id: p.id, name: p.name,
      devices: active.filter((d) => d.person_id === p.id).map((d) => ({
        id: d.id, name: d.name, synced: d.synced, addedBy: d.added_by, addedAt: d.created_at, lastUsedAt: d.last_used_at,
        // Everyone who is already in sees a phone that joined lately.
        isNew: d.id !== who.device.id && Date.now() - Date.parse(d.created_at) < NEWS_DAYS * 86_400_000,
        sessions: open.filter((s) => s.passkey_id === d.id).map((s) => ({ id: s.id, browser: s.browser, since: s.created_at, seen: s.last_seen_at, current: s.id === who.sessionId })),
      })),
    })),
    log: log.map((l) => ({ at: l.at, event: l.event, person: people_.get(l.person_id ?? "") ?? "", device: named.get(l.passkey_id ?? "") ?? "", about: named.get(l.about ?? "") ?? people_.get(l.about ?? "") ?? "" })),
  };
}

/** A link and code for one more phone, for somebody on the list or for a new name. */
export async function invite(who: Admin, person: { id: string } | { name: string }): Promise<{ code: string; link: string; minutes: number; person: string }> {
  let name: string, id: string, add: string | undefined;
  if ("id" in person) {
    const [found] = await people.find({ id: person.id, removed_at: null });
    if (!found) throw new JournalError("not_found", "找不到這個人，請重新整理。");
    ({ id, name } = found);
  } else {
    name = person.name.trim();
    if (!name || name.length > 40) throw new JournalError("invalid_input", "請填名字，40 個字以內。");
    id = randomUUID();
    add = name;
    await record("person.add", { person: who.person.id, passkey: who.device.id, about: id });
  }
  const code = await makeCode("invite", { id, add }, who.device.id);
  if (!code) throw changed();
  return { code, link: `${deskUrl()}/admin/join#${code}`, minutes: CODE_MINUTES, person: name };
}

/** Ends every open session of a phone. Its passkey still works. */
export async function signOutDevice(id: string): Promise<void> {
  await sessions.update({ passkey_id: id, revoked_at: null }, { revoked_at: iso(Date.now()) });
}

const changed = () => new JournalError("invalid_state", "名單剛剛有變動，這次沒有改。請重新整理。");

/** The database looks and changes in one step (admin_close), so two changes at once cannot leave the desk with nobody. */
async function close(who: Admin, target: { p_phone: string; p_person: null } | { p_phone: null; p_person: string }): Promise<void> {
  const result = await databaseCall<"ok" | "refused" | "gone" | "last">("admin_close", { p_by: who.device.id, p_rp_id: passkeyConfig()?.rpId, ...target });
  if (result === "gone") throw new JournalError("not_found", "已經停用或移除了，請重新整理。");
  if (result === "last") throw new JournalError("invalid_input", "這是最後一支能登入的手機。請先加入另一支，再停用它。");
  if (result !== "ok") throw changed();
}

/** The passkey stops working for good, with its sessions and the codes made on it. */
export const disableDevice = (who: Admin, id: string) => close(who, { p_phone: id, p_person: null });

export async function removePerson(who: Admin, id: string): Promise<void> {
  if (id === who.person.id) throw new JournalError("invalid_input", "不能移除自己，請由另一個人操作。");
  await close(who, { p_phone: null, p_person: id });
}

export async function newRecoveryCodes(who: Admin): Promise<string[]> {
  const sheet = await makeRecoveryCodes(who.person.id, who.device.id);
  if (!sheet) throw changed();
  return sheet;
}
