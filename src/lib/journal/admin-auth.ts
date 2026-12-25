// Who is asking. Every owner API goes through forAdmin (admin-http.ts), which
// asks here. Modes: src/lib/admin/config.ts. Sessions: src/lib/admin/sessions.ts.
// The threat model is in docs/security.md.

import { adminMode, atRightAddress, passkeyConfig, type AdminMode } from "@/lib/admin/config";
import { readSession, type Admin } from "@/lib/admin/sessions";
import { acceptsDemo } from "@/lib/demo-request";
import { StoreError } from "@/lib/store/table";

export type { Admin, AdminMode };

export type AdminAuth =
  | ({ ok: true } & Admin)
  | { ok: false; status: 401 | 503; mode: AdminMode; error: "unauthorized" | "not_configured" | "wrong_address" | "storage" };

export async function checkAdmin(request: Request): Promise<AdminAuth> {
  const mode = adminMode();
  if (mode === "unavailable") return { ok: false, status: 503, mode, error: "not_configured" };
  if (!atRightAddress(request)) return { ok: false, status: 503, mode: "unavailable", error: "wrong_address" };
  try {
    const who = await readSession(request);
    return who ? { ok: true, ...who } : { ok: false, status: 401, mode, error: "unauthorized" };
  } catch (error) {
    // No answer from the database means no entry.
    if (error instanceof StoreError) return { ok: false, status: 503, mode, error: "storage" };
    throw error;
  }
}

/** A change must be a JSON request made by our own page, whatever cookies come with it. */
export function writeAllowed(request: Request): boolean {
  const config = passkeyConfig();
  if (adminMode() === "passkey" && request.headers.get("origin") !== config?.origin) return false;
  return acceptsDemo(request);
}
