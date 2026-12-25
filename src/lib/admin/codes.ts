// One-time codes that let ONE new phone enrol for ONE person. None of them opens
// the desk by itself: the phone still has to make a passkey and then sign in.

import { randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { iso, sha256 } from "./sessions";
import { codes, passkeys, type CodeRow } from "./tables";
import { databaseCall, StoreError } from "@/lib/store/table";

/** No 0/O, 1/I/L or U: they are read off paper. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 20;
/** The database sets this and the ten years of a recovery code (admin_make_codes). */
export const CODE_MINUTES = 15;
export const RECOVERY_COUNT = 8;

const draw = () => Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");
export const pretty = (code: string) => code.match(/.{4}/g)!.join("-");
const plain = (typed: string) => typed.toUpperCase().replace(/[^0-9A-Z]/g, "");

const slow = (secret: string, salt: string) =>
  new Promise<string>((resolve, reject) =>
    scrypt(secret, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => (error ? reject(error) : resolve(key.toString("hex")))));

type Made = { hash: string; locator?: string; salt?: string };
/** The database decides, at that moment, whether this phone may still make codes for this person. */
const keep = (kind: CodeRow["kind"], by: string | null, person: { id: string; add?: string }, made: Made[]) =>
  databaseCall<boolean>("admin_make_codes", { p_kind: kind, p_by: by, p_person: person.id, p_name: person.add ?? null, p_codes: made });

/** For the setup command (`by` null) and for a signed-in phone. Returns the code once, or null when it was not made. */
export async function makeCode(kind: "setup" | "invite", person: { id: string; add?: string }, by: string | null): Promise<string | null> {
  const code = draw();
  return (await keep(kind, by, person, [{ hash: sha256("code", code) }])) ? pretty(code) : null;
}

/** A new sheet of recovery codes. Every sheet before it stops working. */
export async function makeRecoveryCodes(personId: string, by: string): Promise<string[] | null> {
  for (let tries = 1; ; tries++) {
    const sheet = Array.from({ length: RECOVERY_COUNT }, draw);
    const made = await Promise.all(sheet.map(async (code) => {
      const salt = randomBytes(16).toString("hex");
      return { hash: await slow(code, salt), locator: code.slice(0, 4), salt };
    }));
    try {
      return (await keep("recovery", by, { id: personId }, made)) ? sheet.map(pretty) : null;
    } catch (error) {
      // Another code already starts with the same four letters. Draw a new sheet.
      if (!(error instanceof StoreError && error.code === "23505") || tries === 5) throw error;
    }
  }
}

/**
 * The open code that was typed, or null. Every try costs the same three lookups
 * and one slow hash, so the time says nothing about whether, or why, it was refused.
 */
export async function findCode(typed: string): Promise<CodeRow | null> {
  const code = plain(typed);
  const open = { used_at: null, revoked_at: null, expires_at: { gt: iso(Date.now()) } };
  const [[quick], [sheet]] = await Promise.all([
    codes.find({ ...open, code_hash: sha256("code", code), kind: { in: ["setup", "invite"] } }),
    codes.find({ ...open, locator: code.slice(0, 4) || "none", kind: "recovery" }),
  ]);
  const hash = await slow(code.slice(0, 64), sheet?.salt ?? "no such code");
  const right = sheet && timingSafeEqual(Buffer.from(hash), Buffer.from(sheet.code_hash));
  const match = quick ?? (right ? sheet : null);
  // A code dies with the phone it was made on. The lookup is made either way, for the same reason.
  const [maker] = await passkeys.find({ id: match?.made_by ?? randomUUID(), revoked_at: null });
  return match && (maker || !match.made_by) ? match : null;
}
