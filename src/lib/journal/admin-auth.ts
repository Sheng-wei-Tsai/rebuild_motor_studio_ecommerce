// Owner console gate for /admin/journal and /api/admin/journal.
//
//   JOURNAL_ADMIN_TOKEN set          -> "token" mode. Owner signs in with the
//                                       token (stored as an HMAC'd httpOnly
//                                       cookie) or sends `Authorization: Bearer`.
//   unset + NODE_ENV === production  -> "unavailable": every request is 503.
//   unset + dev/test                 -> "demo": an explicit demo login button
//                                       is required; anonymous calls are 401.
//
// Cookie-authenticated writes additionally require a same-origin JSON request
// (CSRF guard, same pattern as the StockDesk / demo desk APIs).

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { acceptsDemo } from "@/lib/demo-request";
import { bearerMatches } from "@/lib/journal/pipeline";

export const ADMIN_COOKIE = "hfd-journal-admin";
export type AdminMode = "token" | "demo" | "unavailable";

const demoKeyStore = globalThis as typeof globalThis & { __hfdJournalDemoKey?: string };

function ephemeralDemoKey(): string {
  demoKeyStore.__hfdJournalDemoKey ??= randomBytes(32).toString("hex");
  return demoKeyStore.__hfdJournalDemoKey;
}

export function adminMode(): AdminMode {
  if (process.env.JOURNAL_ADMIN_TOKEN) return "token";
  return process.env.NODE_ENV === "production" ? "unavailable" : "demo";
}

export function sessionValue(mode: AdminMode): string {
  const signingKey = mode === "token" ? process.env.JOURNAL_ADMIN_TOKEN! : ephemeralDemoKey();
  return createHmac("sha256", signingKey).update(`journal-admin-session:${mode}`).digest("hex");
}

function same(a: string, b: string) {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

function cookieValue(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === ADMIN_COOKIE) return decodeURIComponent(v.join("="));
  }
  return null;
}

export type AdminAuth =
  | { ok: true; via: "bearer" | "cookie"; mode: AdminMode }
  | { ok: false; status: 401 | 503; mode: AdminMode };

export function checkAdmin(request: Request): AdminAuth {
  const mode = adminMode();
  if (mode === "unavailable") return { ok: false, status: 503, mode };
  if (mode === "token" && bearerMatches(request.headers.get("authorization"), process.env.JOURNAL_ADMIN_TOKEN!))
    return { ok: true, via: "bearer", mode };
  const cookie = cookieValue(request);
  if (cookie && same(cookie, sessionValue(mode))) return { ok: true, via: "cookie", mode };
  return { ok: false, status: 401, mode };
}

/** Writes over a cookie session must be same-origin JSON. */
export function writeAllowed(request: Request, auth: AdminAuth): boolean {
  if (!auth.ok) return false;
  return auth.via === "bearer" || acceptsDemo(request);
}

export function loginAccepted(body: { token?: unknown; demo?: unknown }): boolean {
  const mode = adminMode();
  if (mode === "token") return typeof body.token === "string" && same(body.token, process.env.JOURNAL_ADMIN_TOKEN!);
  if (mode === "demo") return body.demo === true;
  return false;
}

export function sessionCookie(mode: AdminMode, clear = false): string {
  const attrs = [
    `${ADMIN_COOKIE}=${clear ? "" : sessionValue(mode)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${clear ? 0 : 8 * 60 * 60}`,
  ];
  if (process.env.NODE_ENV === "production") attrs.push("Secure");
  return attrs.join("; ");
}
