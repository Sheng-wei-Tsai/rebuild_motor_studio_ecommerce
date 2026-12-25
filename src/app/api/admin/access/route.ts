import QRCode from "qrcode";
import { accessList, disableDevice, invite, newRecoveryCodes, removePerson, signOutDevice } from "@/lib/admin/access";
import { adminJson, forAdmin } from "@/lib/journal/admin-http";

/** The people, phones and sessions that can open the desk, and what happened lately. */
export async function GET(request: Request) {
  return forAdmin(request, accessList);
}

const LOG = { invite: "code.invite", sign_out: "session.end", disable: "passkey.disable", remove_person: "person.remove", recovery: "code.recovery_sheet" };

/** Every change here needs a fresh passkey check and leaves a log line. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" && Object.hasOwn(LOG, body.action) ? (body.action as keyof typeof LOG) : null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : "";
  return forAdmin(request, async (who) => {
    if (action === "invite" && (id || typeof body?.name === "string")) {
      const made = await invite(who, id ? { id } : { name: body!.name as string });
      return { ...made, qr: await QRCode.toDataURL(made.link, { width: 480, margin: 2, errorCorrectionLevel: "M" }) };
    }
    if (action === "recovery") return { codes: await newRecoveryCodes(who) };
    if (!action || !id || action === "invite") return adminJson({ error: "bad request" }, 400);
    await { sign_out: () => signOutDevice(id), disable: () => disableDevice(id), remove_person: () => removePerson(who, id) }[action]();
    return accessList(who);
  }, { fresh: true, log: action ? LOG[action] : undefined, about: id || undefined });
}
