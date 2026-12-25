// One-time codes that let ONE new phone enrol for ONE person. None of them opens
// the desk by itself: the phone still has to make a passkey and then sign in.

import { randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { iso, sha256 } from "./sessions";
import { codes, type CodeRow } from "./tables";

/** No 0/O, 1/I/L or U: they are read off paper. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 20;
export const CODE_MINUTES = 15;
export const RECOVERY_COUNT = 8;
const RECOVERY_YEARS = 10;

const draw = () => Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("");
export const pretty = (code: string) => code.match(/.{4}/g)!.join("-");
const plain = (typed: string) => typed.toUpperCase().replace(/[^0-9A-Z]/g, "");

const slow = (secret: string, salt: string) =>
  new Promise<string>((resolve, reject) =>
    scrypt(secret, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => (error ? reject(error) : resolve(key.toString("hex")))));

/** For the setup command and for a signed-in phone. Returns the code once; only its hash is kept. */
export async function makeCode(kind: "setup" | "invite", personId: string, madeBy: string | null): Promise<string> {
  const code = draw();
  const now = Date.now();
  await codes.insert({
    id: randomUUID(), kind, person_id: personId, code_hash: sha256("code", code), locator: null, salt: null, made_by: madeBy,
    created_at: iso(now), expires_at: iso(now + CODE_MINUTES * 60_000), used_at: null, revoked_at: null,
  });
  return pretty(code);
}

/** A new sheet of recovery codes. The sheet before it stops working. */
export async function makeRecoveryCodes(personId: string, madeBy: string): Promise<string[]> {
  const made: string[] = [];
  const now = Date.now();
  await codes.update({ kind: "recovery", person_id: personId, used_at: null, revoked_at: null }, { revoked_at: iso(now) });
  while (made.length < RECOVERY_COUNT) {
    const code = draw();
    const salt = randomBytes(16).toString("hex");
    const added = await codes.insert({
      id: randomUUID(), kind: "recovery", person_id: personId, code_hash: await slow(code, salt), locator: code.slice(0, 4), salt, made_by: madeBy,
      created_at: iso(now), expires_at: iso(now + RECOVERY_YEARS * 365 * 86_400_000), used_at: null, revoked_at: null,
    });
    // False: another code already starts with these four letters. Draw again.
    if (added) made.push(pretty(code));
  }
  return made;
}

/**
 * The open code that was typed, or null. Every try costs the same two lookups and
 * one slow hash, so the time says nothing about whether, or why, it was refused.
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
  return quick ?? (right ? sheet : null);
}

/** Uses the code up. False when somebody else just did. */
export async function useUpCode(id: string): Promise<boolean> {
  const now = iso(Date.now());
  return (await codes.update({ id, used_at: null, revoked_at: null, expires_at: { gt: now } }, { used_at: now })).length > 0;
}
