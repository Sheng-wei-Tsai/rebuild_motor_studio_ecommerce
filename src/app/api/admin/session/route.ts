import { record } from "@/lib/admin/audit";
import { adminMode, passkeyConfig } from "@/lib/admin/config";
import { atTheDoor, refused, withCookies } from "@/lib/admin/http";
import { askForPasskey, checkPasskey, forgetCeremony } from "@/lib/admin/passkeys";
import { DEMO_ID, endSession, openSession, refresh, sessionCookie, tidy } from "@/lib/admin/sessions";
import { checkAdmin } from "@/lib/journal/admin-auth";
import { adminJson } from "@/lib/journal/admin-http";

/** What the sign-in screen needs to know. Says nothing about who has a passkey. */
export async function GET(request: Request) {
  const auth = await checkAdmin(request);
  if (auth.ok) return adminJson({ signedIn: true, mode: auth.mode, person: auth.person.name, device: auth.device.name, freshUntil: auth.freshUntil });
  return adminJson({ signedIn: false, mode: auth.mode, error: auth.error, ...(auth.error === "wrong_address" ? { open: passkeyConfig()?.origin } : {}) });
}

/**
 * begin  -> a challenge to sign, and a cookie that ties it to this browser
 * finish -> the signed answer. Signs in, or (`fresh: true`) renews the check of a session.
 */
export async function POST(request: Request) {
  return atTheDoor(request, async (body, count) => {
    const mode = adminMode();
    if (body.action === "logout") {
      const ended = await endSession(request);
      if (ended && mode === "passkey") await record("session.sign_out", { person: ended.person_id, passkey: ended.passkey_id });
      return withCookies(adminJson({ ok: true }), sessionCookie(null));
    }
    // Development only: adminMode() cannot say "demo" in a production build.
    if (mode === "demo") return body.action === "demo" ? withCookies(adminJson({ ok: true }), sessionCookie((await openSession(request, DEMO_ID, DEMO_ID)).key)) : adminJson({ error: "bad request" }, 400);

    const auth = body.fresh === true ? await checkAdmin(request) : null;
    if (auth && !auth.ok) return adminJson({ error: auth.error, mode: auth.mode }, auth.status);
    if (body.action === "begin") {
      const tooMany = await count("ask");
      if (tooMany) return tooMany;
      const { options, cookie } = await askForPasskey(auth);
      return withCookies(adminJson({ options }), cookie);
    }
    if (body.action !== "finish") return adminJson({ error: "bad request" }, 400);
    const passkey = await checkPasskey(request, body.answer, auth);
    if (!passkey) return withCookies(refused(), forgetCeremony());
    if (auth) return withCookies((await refresh(auth.sessionId)) ? adminJson({ ok: true }) : refused(), forgetCeremony());
    const { key } = await openSession(request, passkey.person_id, passkey.id);
    await record("session.sign_in", { person: passkey.person_id, passkey: passkey.id });
    await tidy();
    return withCookies(adminJson({ ok: true }), sessionCookie(key), forgetCeremony());
  });
}
