import { adminMode, atRightAddress, passkeyConfig } from "@/lib/admin/config";
import { record } from "@/lib/admin/audit";
import { DEMO_ID, endSession, openSession, sessionCookie } from "@/lib/admin/sessions";
import { checkAdmin, writeAllowed } from "@/lib/journal/admin-auth";
import { adminJson } from "@/lib/journal/admin-http";

/** What the sign-in screen needs to know. Says nothing about who has a passkey. */
export async function GET(request: Request) {
  const auth = await checkAdmin(request);
  if (auth.ok) return adminJson({ signedIn: true, mode: auth.mode, person: auth.person.name, device: auth.device.name, freshUntil: auth.freshUntil });
  return adminJson({ signedIn: false, mode: auth.mode, error: auth.error, ...(auth.error === "wrong_address" ? { open: passkeyConfig()?.origin } : {}) });
}

export async function POST(request: Request) {
  const mode = adminMode();
  if (mode === "unavailable" || !atRightAddress(request)) return adminJson({ error: "not_configured", mode: "unavailable" }, 503);
  if (!writeAllowed(request)) return adminJson({ error: "forbidden" }, 403);
  const body = (await request.json().catch(() => null)) as { action?: unknown } | null;
  const signedIn = (key: string | null) => {
    const res = adminJson({ ok: true, mode });
    res.headers.set("set-cookie", sessionCookie(key));
    return res;
  };
  if (body?.action === "logout") {
    const ended = await endSession(request);
    if (ended) await record("session.sign_out", { person: ended.person_id, passkey: ended.passkey_id });
    return signedIn(null);
  }
  // Development only: adminMode() cannot say "demo" in a production build.
  if (body?.action === "demo" && mode === "demo") return signedIn((await openSession(request, DEMO_ID, DEMO_ID)).key);
  return adminJson({ error: "bad request" }, 400);
}
