// How often a stranger may try. Counted in the database, so every server
// instance sees the same number.
//
// Nothing here can lock the owner out of the desk: keys are 256-bit and codes
// about 100-bit, so limits only keep noise and load down. A browser that has
// signed in before is counted by itself (knownBrowser), not by its address: someone
// else on the shop's Wi-Fi, or behind the same mobile carrier, cannot use up its tries.

import { isIPv6 } from "node:net";
import { database, StoreError } from "@/lib/store/table";
import { keyed, knownBrowser } from "./sessions";

const LIMITS = {
  /** Starting a sign-in or a fresh check. */
  ask: { max: 40, seconds: 600 },
  /** Typing a setup, invite or recovery code. */
  code: { max: 8, seconds: 900 },
  /** Typing the posting page's 8-digit code. */
  posting: { max: 8, seconds: 900 },
  /** Log lines about wrong codes, for the whole site: a stranger must not be able to fill the log. */
  noise: { max: 30, seconds: 3600 },
  /** Log lines about refused passkeys that the shop knows. Counted apart, so wrong codes cannot keep them out. */
  refusal: { max: 30, seconds: 3600 },
} as const;

const memory = globalThis as typeof globalThis & { __hfdAdminLimits?: Map<string, { until: number; hits: number }> };

/** The /64 of an IPv6 address: one home or phone has all of it. */
export function network(written: string): string {
  // An IPv4 address in IPv6 clothes.
  const address = written.replace(/^::ffff:(?=[\d.]+$)/i, "");
  if (!isIPv6(address)) return address;
  const [head, tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  return [...left, ...Array(tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length)).fill("0"), ...right].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

async function hit(kind: keyof typeof LIMITS, who: string): Promise<boolean> {
  const { max, seconds } = LIMITS[kind];
  // Keyed, so the table cannot be turned back into addresses.
  const key = `${kind}:${keyed(who).toString("hex")}`;
  const db = database();
  if (db) {
    const { data, error } = await db.rpc("admin_limit", { p_key: key, p_max: max, p_seconds: seconds }).abortSignal(AbortSignal.timeout(4000));
    if (error || typeof data !== "boolean") throw new StoreError("admin_limits", error?.code);
    return data;
  }
  if (process.env.NODE_ENV === "production") throw new StoreError("admin_limits", "no database");
  const all = (memory.__hfdAdminLimits ??= new Map());
  const now = Date.now();
  const open = all.get(key);
  const row = open && open.until > now ? open : { until: now + seconds * 1000, hits: 0 };
  row.hits++;
  all.set(key, row);
  return row.hits <= max;
}

export async function allowed(kind: "ask" | "code" | "posting", request: Request): Promise<boolean> {
  const known = knownBrowser(request);
  // Vercel writes this header itself and drops whatever the caller sent.
  const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  return hit(kind, known ? `browser ${known}` : `address ${network(address)}`);
}

export const noiseAllowed = (kind: "noise" | "refusal") => hit(kind, "site");
