// Signed-in browsers. The cookie holds a random key; the database holds only its
// SHA-256, so a copy of the table opens nothing and any session can be ended.

import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { database } from "@/lib/store/table";
import { adminMode } from "./config";
import { passkeys, people, sessions, type SessionRow } from "./tables";

export const IDLE_MINUTES = 30;
export const SESSION_HOURS = 12;
/** How long one passkey check covers exports and deletions. A change to who may sign in wants its own. */
export const FRESH_MINUTES = 5;
const MINUTE = 60_000;
/** Milliseconds to wait for the database before saying the desk cannot be reached. */
const PATIENCE = 3000;

export const DEMO_ID = "00000000-0000-4000-8000-000000000000";

export type Admin = {
  mode: "passkey" | "demo";
  person: { id: string; name: string };
  device: { id: string; name: string };
  sessionId: string;
  /** The last passkey check counts until then (ISO time). */
  freshUntil: string;
};

export const sha256 = (kind: string, text: string) => createHash("sha256").update(`hfd-admin:${kind}:${text}`).digest("hex");
export const iso = (ms: number) => new Date(ms).toISOString();

const cookieName = () => (adminMode() === "demo" ? "hfd-admin-demo" : "__Host-hfd-admin");

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, v] = part.trim().split("=");
    if (k === name && /^[A-Za-z0-9_-]{43}$/.test(v ?? "")) return v;
  }
  return null;
}

/** `__Host-`: https only, this exact host, never set by a subdomain. */
export function hostCookie(name: string, value: string, seconds: number): string {
  return [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${seconds}`, ...(name.startsWith("__Host-") ? ["Secure"] : [])].join("; ");
}
export const sessionCookie = (key: string | null) => hostCookie(cookieName(), key ?? "", key ? SESSION_HOURS * 3600 : 0);

/** "iPhone", "Android 手機": enough to recognise a line in the list. */
export function browserName(request: Request): string {
  const agent = request.headers.get("user-agent") ?? "";
  return /iPhone/.test(agent) ? "iPhone" : /iPad/.test(agent) ? "iPad" : /Android/.test(agent) ? "Android 手機" : /Macintosh/.test(agent) ? "Mac" : /Windows/.test(agent) ? "Windows 電腦" : "瀏覽器";
}

/** A new session with a new key. Whatever this browser had before ends here. */
export async function openSession(request: Request, personId: string, passkeyId: string): Promise<{ key: string; row: SessionRow }> {
  const key = randomBytes(32).toString("base64url");
  const now = Date.now();
  const row: SessionRow = {
    id: randomUUID(), token_hash: sha256("session", key), person_id: personId, passkey_id: passkeyId, browser: browserName(request),
    created_at: iso(now), last_seen_at: iso(now), fresh_at: iso(now), idle_expires_at: iso(now + IDLE_MINUTES * MINUTE),
    expires_at: iso(now + SESSION_HOURS * 60 * MINUTE), revoked_at: null,
  };
  await endSession(request);
  await sessions.insert(row);
  return { key, row };
}

export async function endSession(request: Request): Promise<SessionRow | null> {
  const key = readCookie(request, cookieName());
  if (!key) return null;
  const [ended] = await sessions.update({ token_hash: sha256("session", key), revoked_at: null }, { revoked_at: iso(Date.now()) });
  return ended ?? null;
}

const MARK = "__Host-hfd-known";
const MARK_DAYS = 180;
/** Keyed with a secret only the server has. */
export const keyed = (text: string) =>
  createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY || (local.__hfdLocalKey ??= randomBytes(32).toString("hex"))).update(text).digest();
const local = globalThis as typeof globalThis & { __hfdLocalKey?: string };
const seal = (id: string) => id + keyed(`known browser ${id}`).subarray(0, 24).toString("base64url");

/**
 * "This browser has signed in before." Opens nothing. It gives the browser tries of its
 * own (limits.ts), so a stranger on the same address cannot use them up. Signing out,
 * here or from the list, leaves it. A number and our seal on it: nobody can make one up.
 */
export const knownCookie = (request: Request) => hostCookie(MARK, seal(knownBrowser(request) ?? randomBytes(9).toString("base64url").slice(0, 11)), MARK_DAYS * 86_400);
export function knownBrowser(request: Request): string | null {
  const mark = readCookie(request, MARK);
  const id = mark?.slice(0, 11);
  return id && timingSafeEqual(Buffer.from(mark!), Buffer.from(seal(id))) ? id : null;
}

export async function readSession(request: Request): Promise<Admin | null> {
  const key = readCookie(request, cookieName());
  if (!key) return null;
  const now = Date.now();
  const open = { token_hash: sha256("session", key), revoked_at: null, idle_expires_at: { gt: iso(now) }, expires_at: { gt: iso(now) } };
  // Asked together: a handful of rows each, and one trip's wait instead of three.
  const [[row], phones, everyone] = await Promise.all([
    sessions.find(open, { patience: PATIENCE }), passkeys.find({ revoked_at: null }, { patience: PATIENCE }), people.find({ removed_at: null }, { patience: PATIENCE }),
  ]);
  if (!row) return null;
  const mode = adminMode() === "demo" ? "demo" : "passkey";
  const person = mode === "demo" ? { id: DEMO_ID, name: "示範" } : everyone.find((p) => p.id === row.person_id);
  const device = mode === "demo" ? { id: DEMO_ID, name: "示範裝置" } : phones.find((p) => p.id === row.passkey_id && p.person_id === row.person_id);
  if (!person || !device) return null;
  if (now - Date.parse(row.last_seen_at) > MINUTE)
    await sessions.update(open, { last_seen_at: iso(now), idle_expires_at: iso(Math.min(now + IDLE_MINUTES * MINUTE, Date.parse(row.expires_at))) });
  return {
    mode, person: { id: person.id, name: person.name }, device: { id: device.id, name: device.name }, sessionId: row.id,
    freshUntil: iso(Date.parse(row.fresh_at) + FRESH_MINUTES * MINUTE),
  };
}

export const isFresh = (who: Admin) => Date.parse(who.freshUntil) > Date.now();

export async function refresh(sessionId: string): Promise<boolean> {
  return (await sessions.update({ id: sessionId, revoked_at: null }, { fresh_at: iso(Date.now()) })).length > 0;
}

/** Drops what has long run out. Never in the way of a sign-in. */
export async function tidy(): Promise<void> {
  const db = database();
  if (db) await db.rpc("admin_tidy").abortSignal(AbortSignal.timeout(4000)).then(() => {}, () => {});
}
