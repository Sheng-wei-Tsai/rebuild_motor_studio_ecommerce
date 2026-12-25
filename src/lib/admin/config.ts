// Where the owner's sign-in may run.
//
//   ADMIN_RP_ID + ADMIN_ORIGIN valid (and a database) -> "passkey"
//   neither set, no database, `next dev` or tests     -> "demo": a button, everything in memory only
//   anything else                                     -> "unavailable": every owner API answers 503
//
// A passkey belongs to one domain (the relying-party id) and stops working when
// the domain changes, so both values are written down, never guessed from the
// request. A half-filled or wrong setting closes the desk instead of falling back.

import { siteUrl } from "@/lib/line/client";

export type AdminMode = "passkey" | "demo" | "unavailable";
export type PasskeyConfig = { rpId: string; origin: string };
type Env = Record<string, string | undefined>;

/** Hosts shared by strangers: a passkey for one of these would belong to everyone on it. */
const SHARED = new Set(["vercel.app", "com.tw", "org.tw", "idv.tw", "github.io", "pages.dev", "netlify.app"]);

export function passkeyConfig(env: Env = process.env): PasskeyConfig | null {
  const rpId = env.ADMIN_RP_ID?.trim() ?? "";
  const url = URL.parse(env.ADMIN_ORIGIN?.trim() ?? "");
  if (!rpId || !url || url.origin !== env.ADMIN_ORIGIN?.trim()) return null;
  const local = url.hostname === "localhost";
  if (url.protocol !== "https:" && !local) return null;
  if (url.hostname !== rpId && !(url.hostname.endsWith(`.${rpId}`) && rpId.includes("."))) return null;
  return SHARED.has(rpId) ? null : { rpId, origin: url.origin };
}

export function adminMode(env: Env = process.env): AdminMode {
  // Next writes NODE_ENV into the build, so no setting can bring the demo to a deployment, previews included.
  const production = process.env.NODE_ENV === "production";
  if (env.ADMIN_RP_ID?.trim() || env.ADMIN_ORIGIN?.trim()) {
    if (!passkeyConfig(env)) return "unavailable";
    return production && !(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) ? "unavailable" : "passkey";
  }
  // A developer's computer connected to a real database holds real customers: no demo button there either.
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) return "unavailable";
  return !production && (env.NODE_ENV === "development" || env.NODE_ENV === "test") ? "demo" : "unavailable";
}

/** Links to the desk always use the address its passkeys belong to. */
export const deskUrl = () => passkeyConfig()?.origin ?? siteUrl();

/** The real sign-in is set up: people, not the demo button, can open the desk. */
export const adminReady = () => adminMode() === "passkey";

/** The desk opens on its own address only. A preview or old address is turned away, with the right one to use. */
export function atRightAddress(request: Request): boolean {
  const config = passkeyConfig();
  if (!config) return true;
  return (request.headers.get("host") ?? new URL(request.url).host) === new URL(config.origin).host;
}
