// Where the owner's sign-in may run.
//
//   ADMIN_RP_ID + ADMIN_ORIGIN valid, and a database  -> "passkey"
//   neither set, no database, `next dev` or tests     -> "demo": a button, everything in memory only
//   anything else                                     -> "unavailable": every owner API answers 503
//
// A passkey belongs to one host (the relying-party id) and stops working when that
// host changes, so the address is written down, never guessed from the request. A
// half-filled or wrong setting closes the desk instead of falling back.

import { deskAddress } from "./address.mjs";
import { siteUrl } from "@/lib/site";

export type AdminMode = "passkey" | "demo" | "unavailable";
type Env = Record<string, string | undefined>;

export const passkeyConfig = (env: Env = process.env) => deskAddress(env);

export function adminMode(env: Env = process.env): AdminMode {
  const database = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
  if (env.ADMIN_RP_ID?.trim() || env.ADMIN_ORIGIN?.trim()) return database && passkeyConfig(env) ? "passkey" : "unavailable";
  // A developer's computer connected to a real database holds real customers: no demo button there either.
  if (database) return "unavailable";
  // Next writes NODE_ENV into the build, so no setting can bring the demo to a deployment, previews included.
  return process.env.NODE_ENV !== "production" && (env.NODE_ENV === "development" || env.NODE_ENV === "test") ? "demo" : "unavailable";
}

/** For every link to /admin and /post. */
export const deskUrl = () => passkeyConfig()?.origin ?? siteUrl();

/** The real sign-in is set up: people, not the demo button, can open the desk. */
export const adminReady = () => adminMode() === "passkey";

/** /admin and /post answer on the desk's own host only. A preview, the public site or an old address is turned away. */
export function atDesk(request: Request): boolean {
  const config = passkeyConfig();
  if (!config) return process.env.NODE_ENV !== "production";
  return (request.headers.get("host") ?? new URL(request.url).host) === config.host;
}
