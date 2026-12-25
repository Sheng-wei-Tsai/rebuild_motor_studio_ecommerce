import { after } from "next/server";
import { adminMode, deskUrl } from "@/lib/admin/config";
import { atTheDoor, refused, withCookies } from "@/lib/admin/http";
import { askToEnrol, enrol, forgetCeremony } from "@/lib/admin/passkeys";
import { adminJson } from "@/lib/journal/admin-http";
import { notifyOwners } from "@/lib/line/client";

/**
 * Adds this phone with a one-time setup, invite or recovery code.
 * It never signs in: the new passkey does that next, on its own.
 */
export async function POST(request: Request) {
  return atTheDoor(request, async (body, count) => {
    if (adminMode() !== "passkey") return adminJson({ error: "not_configured" }, 503);
    if (body.action === "begin") {
      const tooMany = await count("code");
      if (tooMany) return tooMany;
      const asked = await askToEnrol(typeof body.code === "string" ? body.code.slice(0, 64) : "");
      return asked ? withCookies(adminJson({ options: asked.options, person: asked.person }), asked.cookie) : refused();
    }
    if (body.action !== "finish") return adminJson({ error: "bad request" }, 400);
    const added = await enrol(request, body.answer);
    if (!added) return withCookies(refused(), forgetCeremony());
    // Tells the people already in, wherever they are. The page itself shows it for two weeks.
    after(() => notifyOwners([{ type: "text", text: `後台多了一支可以登入的手機（${added.passkey.name}）。如果不是你們加的，請馬上到這裡停用它：\n${deskUrl()}/admin/access` }]).catch(() => false));
    return withCookies(adminJson({ ok: true, person: added.person.name }), forgetCeremony());
  });
}
