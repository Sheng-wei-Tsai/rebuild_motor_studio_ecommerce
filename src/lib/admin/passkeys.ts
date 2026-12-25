// The WebAuthn ceremonies. The browser proves it holds a passkey by signing a
// challenge; @simplewebauthn/server checks the signature, origin, domain and
// that the phone verified its owner (face, finger or PIN).
//
// A challenge is random, lives five minutes, belongs to the browser that asked
// (an httpOnly cookie) and is used up before anything else is looked at.

import { generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { after } from "next/server";
import { record } from "./audit";
import { findCode } from "./codes";
import { passkeyConfig } from "./config";
import { noiseAllowed } from "./limits";
import { browserName, hostCookie, iso, readCookie, sha256, type Admin } from "./sessions";
import { challenges, passkeys, people, type ChallengeRow, type PasskeyRow } from "./tables";
import { databaseCall } from "@/lib/store/table";

const COOKIE = "__Host-hfd-ceremony";
const MINUTES = 5;
const TRANSPORTS = ["internal", "hybrid", "usb", "nfc", "ble", "smart-card"];
export const forgetCeremony = () => hostCookie(COOKIE, "", 0);

const config = () => {
  const found = passkeyConfig();
  if (!found) throw new Error("passkeys are not set up");
  return found;
};
/** What the passkey stores as its user: the person's id, never a name or address. */
const handle = (personId: string) => new Uint8Array(Buffer.from(personId.replaceAll("-", ""), "hex"));

async function keepChallenge(row: Pick<ChallengeRow, "purpose" | "challenge"> & Partial<ChallengeRow>): Promise<string> {
  const mark = randomBytes(32).toString("base64url");
  await challenges.insert({ browser_hash: sha256("ceremony", mark), session_id: null, code_id: null, act_hash: null, expires_at: iso(Date.now() + MINUTES * 60_000), used_at: null, ...row });
  return hostCookie(COOKIE, mark, MINUTES * 60);
}

/** Asked for inside a frame. The library lets this pass when the browser leaves out `topOrigin`, as Safari does; the admin is never framed. */
const framed = (answer: AuthenticationResponseJSON | RegistrationResponseJSON) =>
  (JSON.parse(Buffer.from(answer.response.clientDataJSON, "base64url").toString()) as { crossOrigin?: unknown }).crossOrigin === true;

/** One statement finds and uses up the challenge, so it cannot answer twice. */
async function takeChallenge(request: Request, asked: Pick<ChallengeRow, "purpose"> & Partial<ChallengeRow>): Promise<ChallengeRow | null> {
  const mark = readCookie(request, COOKIE);
  if (!mark) return null;
  const now = iso(Date.now());
  const [row] = await challenges.update({ browser_hash: sha256("ceremony", mark), ...asked, used_at: null, expires_at: { gt: now } }, { used_at: now });
  return row ?? null;
}

/** A passkey nobody has. An unknown credential is checked against it, to take as long as a known one. */
const decoy = (() => {
  const { x, y } = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey.export({ format: "jwk" });
  const head = Buffer.from("a5010203262001215820", "hex");
  return Buffer.concat([head, Buffer.from(x!, "base64url"), Buffer.from("225820", "hex"), Buffer.from(y!, "base64url")]).toString("base64url");
})();

// ---------------------------------------------------------------------------
// Signing in, the fresh check, and the check for one change
// ---------------------------------------------------------------------------
/** What a challenge is for. `act`: the one change to who may sign in that it is good for, written out in full. */
const purposeOf = (who: Admin | null, act?: string) =>
  who ? { purpose: act ? ("change" as const) : ("fresh" as const), session_id: who.sessionId, act_hash: act ? sha256("act", act) : null } : { purpose: "sign_in" as const };

export async function askForPasskey(who: Admin | null, act?: string) {
  const { rpId } = config();
  // Signing in names no passkey, so the answer tells a stranger nothing about who has one.
  const [mine] = who ? await passkeys.find({ id: who.device.id, revoked_at: null }) : [];
  const options = await generateAuthenticationOptions({
    rpID: rpId, userVerification: "required", timeout: MINUTES * 60_000,
    ...(mine ? { allowCredentials: [{ id: mine.credential_id, transports: mine.transports }] } : {}),
  });
  const cookie = await keepChallenge({ ...purposeOf(who, act), challenge: options.challenge });
  return { options, cookie };
}

/** The passkey that answered, or null for any reason at all. `who` and `act`: the session and the change it was asked for. */
export async function checkPasskey(request: Request, answer: unknown, who: Admin | null, act?: string): Promise<PasskeyRow | null> {
  const { rpId, origin } = config();
  const asked = await takeChallenge(request, purposeOf(who, act));
  if (!asked) return null;
  const response = answer as AuthenticationResponseJSON;
  const id = typeof response?.id === "string" ? response.id : "";
  const [found] = await passkeys.find({ credential_id: id || "none", rp_id: rpId, revoked_at: null });
  const known = found && (!who || found.id === who.device.id) ? found : null;
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response, expectedChallenge: asked.challenge, expectedOrigin: origin, expectedRPID: rpId, requireUserVerification: true,
      credential: { id, publicKey: new Uint8Array(Buffer.from(known?.public_key ?? decoy, "base64url")), counter: Number(known?.counter ?? 0) },
    });
    const claimed = response.response.userHandle;
    if (verified && known && !framed(response) && (!claimed || claimed === Buffer.from(handle(known.person_id)).toString("base64url"))) {
      // Synced passkeys always report 0. Others count up; a count that stands still or goes back
      // means a copy, and the library has refused it. Two answers with one count: one gets in.
      const [used] = await passkeys.update({ id: known.id, counter: known.counter, revoked_at: null }, {
        counter: authenticationInfo.newCounter, synced: authenticationInfo.credentialBackedUp, last_used_at: iso(Date.now()),
      });
      if (used) return used;
    }
  } catch {
    // Wrong origin, domain, challenge, signature or count, or no face/finger/PIN. All the same to the caller.
  }
  // After the answer: the extra work must not show that this passkey is known.
  if (known) after(async () => void ((await noiseAllowed("refusal")) && (await record("passkey.refused", { person: known.person_id, passkey: known.id }))));
  return null;
}

// ---------------------------------------------------------------------------
// Adding a phone with a one-time code
// ---------------------------------------------------------------------------
export async function askToEnrol(typed: string) {
  const { rpId } = config();
  const code = await findCode(typed);
  const [person] = await people.find({ id: code?.person_id ?? randomUUID(), removed_at: null });
  if (!code || !person) {
    if (await noiseAllowed("noise")) await record("code.refused");
    return null;
  }
  const has = await passkeys.find({ person_id: person.id, rp_id: rpId, revoked_at: null });
  const options = await generateRegistrationOptions({
    rpName: "好發達車業後台", rpID: rpId, userID: handle(person.id), userName: person.name, userDisplayName: person.name, timeout: MINUTES * 60_000,
    // A phone that is already in need not join twice.
    excludeCredentials: has.map((p) => ({ id: p.credential_id, transports: p.transports })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  const cookie = await keepChallenge({ purpose: "enrol", challenge: options.challenge, code_id: code.id });
  return { options, cookie, person: person.name };
}

export async function enrol(request: Request, answer: unknown): Promise<{ person: string; passkey: PasskeyRow } | null> {
  const { rpId, origin } = config();
  const asked = await takeChallenge(request, { purpose: "enrol" });
  if (!asked) return null;
  let info;
  try {
    const result = await verifyRegistrationResponse({
      response: answer as RegistrationResponseJSON, expectedChallenge: asked.challenge, expectedOrigin: origin, expectedRPID: rpId, requireUserVerification: true,
    });
    if (!result.verified || framed(answer as RegistrationResponseJSON)) return null;
    info = result.registrationInfo;
  } catch {
    return null;
  }
  // Last of all, so a cancelled or failed try does not cost the code. The database looks at the
  // code, its person and the phone it was made on, uses it up and adds this phone, in one step.
  const passkey = await databaseCall<PasskeyRow | null>("admin_enrol", {
    p_code: asked.code_id,
    p_passkey: {
      credential_id: info.credential.id, public_key: Buffer.from(info.credential.publicKey).toString("base64url"), counter: info.credential.counter,
      transports: TRANSPORTS.filter((t) => info.credential.transports?.includes(t)), rp_id: rpId, synced: info.credentialBackedUp, name: browserName(request),
    },
  });
  if (!passkey) return null;
  const [person] = await people.find({ id: passkey.person_id });
  return { person: person?.name ?? "", passkey };
}
