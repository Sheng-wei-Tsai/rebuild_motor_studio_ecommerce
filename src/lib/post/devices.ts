// Signing a phone in to /post without typing a password.
//
//   * The owner asks for a link in LINE (「發文」) or in /admin, and opens it or
//     scans its QR code. The link works once, for a short time.
//   * iPhone home-screen apps keep their own cookies, so an app added to the home
//     screen starts signed out. An 8-digit code, shown next to the link, covers that.
//   * Each phone gets its own long random key, kept in an httpOnly cookie. Only
//     its SHA-256 is stored, and any phone can be switched off on its own.

import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { database, databaseCall, table } from "@/lib/store/table";

/** `__Host-`: https only and this exact host. In production that is the desk's own host, so no public page has it. */
const cookieName = () => (process.env.NODE_ENV === "production" ? "__Host-hfd-post" : "hfd-post");
const DEVICE_DAYS = 180;
const LINK_MINUTES = 15;
/**
 * Wrong codes, from everybody together, before every open code is thrown away: at most
 * 1 chance in 1,000,000. One address gets 8 tries in 15 minutes (lib/admin/limits.ts),
 * so it takes 13 of them to spoil a code, and a link cannot be spoiled at all.
 */
export const MAX_MISSES = 100;
const DAY = 86_400_000;

export type Device = { id: string; token_hash: string; name: string; created_at: string; last_seen_at: string; expires_at: string; revoked_at: string | null };
type Link = { link_hash: string; code_hash: string | null; misses: number; expires_at: string; used_at: string | null; created_at: string };
const devices = table<Device>("post_devices", [["id"], ["token_hash"]]);
const links = table<Link>("post_links", [["link_hash"]]);

const hash = (s: string) => createHash("sha256").update(`hfd-post:${s}`).digest("hex");
const iso = (ms: number) => new Date(ms).toISOString();

export type LoginLink = { token: string; code: string; minutes: number };

export async function createLoginLink(): Promise<LoginLink> {
  const token = randomBytes(32).toString("base64url");
  const code = String(randomInt(0, 100_000_000)).padStart(8, "0");
  await links.remove({ expires_at: { lt: iso(Date.now() - DAY) } });
  await links.insert({ link_hash: hash(token), code_hash: hash(code), misses: 0, expires_at: iso(Date.now() + LINK_MINUTES * 60_000), used_at: null, created_at: iso(Date.now()) });
  return { token, code, minutes: LINK_MINUTES };
}

/** post_redeem (008) for development without a database. */
async function redeemInMemory(which: { code_hash: string } | { link_hash: string }): Promise<boolean> {
  const open = { used_at: null, expires_at: { gt: iso(Date.now()) } };
  if ((await links.update({ ...open, ...which }, { used_at: iso(Date.now()) })).length) return true;
  if ("code_hash" in which)
    for (const l of await links.find({ ...open, code_hash: { not: null } }))
      await links.update({ link_hash: l.link_hash }, { misses: l.misses + 1, ...(l.misses + 1 >= MAX_MISSES ? { code_hash: null } : {}) });
  return false;
}

/** Uses up a link or code and returns the new phone's key, or null. */
export async function redeemLogin(secret: string, name: string): Promise<string | null> {
  const isCode = /^\d{8}$/.test(secret);
  if (!isCode && !/^[A-Za-z0-9_-]{43}$/.test(secret)) return null;
  // One step in the database: a link or code works once, and guesses sent together are all counted.
  const good = database()
    ? await databaseCall<boolean>("post_redeem", { p_link: isCode ? null : hash(secret), p_code: isCode ? hash(secret) : null, p_max: MAX_MISSES })
    : await redeemInMemory(isCode ? { code_hash: hash(secret) } : { link_hash: hash(secret) });
  if (!good) return null;
  const key = randomBytes(32).toString("base64url");
  const at = iso(Date.now());
  await devices.insert({ id: randomUUID(), token_hash: hash(key), name: name.slice(0, 40), created_at: at, last_seen_at: at, expires_at: iso(Date.now() + DEVICE_DAYS * DAY), revoked_at: null });
  return key;
}

function cookieKey(request: Request): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, v] = part.trim().split("=");
    if (k === cookieName() && /^[A-Za-z0-9_-]{43}$/.test(v ?? "")) return v;
  }
  return null;
}

/** The phone behind a request, or null. Its 180 days start again whenever it is used. */
export async function readDevice(request: Request): Promise<Device | null> {
  const key = cookieKey(request);
  if (!key) return null;
  const [device] = await devices.find({ token_hash: hash(key), revoked_at: null, expires_at: { gt: iso(Date.now()) } });
  if (!device) return null;
  if (Date.now() - Date.parse(device.last_seen_at) > DAY)
    await devices.update({ id: device.id }, { last_seen_at: iso(Date.now()), expires_at: iso(Date.now() + DEVICE_DAYS * DAY) });
  return device;
}

export function deviceCookie(key: string | null): string {
  const attrs = [`${cookieName()}=${key ?? ""}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${key ? DEVICE_DAYS * 86_400 : 0}`];
  if (process.env.NODE_ENV === "production") attrs.push("Secure");
  return attrs.join("; ");
}
/** Sent again on use, so the cookie lives as long as the phone's place in the list. */
export function renewedCookie(request: Request): string | null {
  const key = cookieKey(request);
  return key ? deviceCookie(key) : null;
}

export async function listDevices(): Promise<{ id: string; name: string; createdAt: string; lastSeenAt: string }[]> {
  const rows = await devices.find({ revoked_at: null, expires_at: { gt: iso(Date.now()) } }, { order: "last_seen_at", ascending: false });
  return rows.map((d) => ({ id: d.id, name: d.name, createdAt: d.created_at, lastSeenAt: d.last_seen_at }));
}

export async function revokeDevice(id: string): Promise<boolean> {
  return (await devices.update({ id, revoked_at: null }, { revoked_at: iso(Date.now()) })).length > 0;
}
