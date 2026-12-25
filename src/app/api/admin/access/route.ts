import { after } from "next/server";
import QRCode from "qrcode";
import { accessList, disableDevice, invite, newRecoveryCodes, removePerson, signOutDevice } from "@/lib/admin/access";
import { deskUrl } from "@/lib/admin/config";
import { adminJson, forAdmin } from "@/lib/journal/admin-http";
import { notifyOwners } from "@/lib/line/client";

/** The people, phones and sessions that can open the desk, and what happened lately. */
export async function GET(request: Request) {
  return forAdmin(request, accessList);
}

const LOG = { invite: "code.invite", sign_out: "session.end", disable: "passkey.disable", remove_person: "person.remove", recovery: "code.recovery_sheet" };

/** Tells the owners wherever they are. The list is what counts: this may not arrive. */
const tell = (what: string) =>
  after(() => notifyOwners([{ type: "text", text: `${what}\n如果不是你們做的，請馬上看：\n${deskUrl()}/admin/access` }]).catch(() => false));

/**
 * Changes to who may sign in. Each leaves a log line and needs a passkey check of its
 * own, for exactly this action, this id and this name. Signing a phone out changes
 * nobody's rights: there the last five minutes count.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" && Object.hasOwn(LOG, body.action) ? (body.action as keyof typeof LOG) : null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const whole = action === "recovery" || (action !== null && Boolean(id || (action === "invite" && name)));
  return forAdmin(request, async (who) => {
    if (!whole) return adminJson({ error: "bad request" }, 400);
    if (action === "invite") {
      const made = await invite(who, id ? { id } : { name });
      return { ...made, qr: await QRCode.toDataURL(made.link, { width: 480, margin: 2, errorCorrectionLevel: "M" }) };
    }
    if (action === "recovery") return { codes: await newRecoveryCodes(who) };
    if (action === "sign_out") await signOutDevice(id);
    if (action === "disable") {
      await disableDevice(who, id);
      tell("後台有一支手機被停用，不能再登入。");
    }
    if (action === "remove_person") {
      await removePerson(who, id);
      tell("後台有一個人被移除，他的手機都不能再登入。");
    }
    return accessList(who);
  }, {
    ...(action === "sign_out" ? { fresh: true } : whole ? { confirm: { act: JSON.stringify([action, id, id ? "" : name]), answer: body?.answer } } : {}),
    log: whole ? LOG[action!] : undefined, about: id || undefined,
  });
}
