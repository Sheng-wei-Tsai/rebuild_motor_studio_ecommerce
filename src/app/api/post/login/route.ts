import { allowed } from "@/lib/admin/limits";
import { createLoginLink, deviceCookie, readDevice, redeemLogin, revokeDevice } from "@/lib/post/devices";
import { forPhone, reply, sameSite, wrongAddress } from "@/lib/post/http";

/** "iPhone", "Android": enough to recognise a phone in the list, nothing more. */
function phoneName(request: Request): string {
  const agent = request.headers.get("user-agent") ?? "";
  const kind = /iPhone/.test(agent) ? "iPhone" : /iPad/.test(agent) ? "iPad" : /Android/.test(agent) ? "Android 手機" : /Macintosh|Windows/.test(agent) ? "電腦" : "手機";
  return kind;
}

/** Signs this phone in with a one-time link or code. */
export async function POST(request: Request) {
  const elsewhere = wrongAddress(request);
  if (elsewhere) return elsewhere;
  if (!sameSite(request)) return reply({ error: "forbidden" }, 403);
  const body = (await request.json().catch(() => null)) as { secret?: unknown; home?: unknown } | null;
  const secret = typeof body?.secret === "string" ? body.secret.replace(/\s/g, "") : "";
  try {
    if (await readDevice(request)) return reply({ ok: true });
    // Only the short code can be guessed. A link always gets its answer.
    if (/^\d{8}$/.test(secret) && !(await allowed("posting", request))) return reply({ error: "too_many", message: "試太多次了。請等 15 分鐘，或在 LINE 傳「發文」用連結登入。" }, 429);
    const key = await redeemLogin(secret, `${phoneName(request)}${body?.home === true ? "（主畫面）" : ""}`);
    if (!key) return reply({ error: "invalid", message: "連結或代碼已用過、過期或不正確。請在 LINE 再傳一次「發文」。" }, 401);
    return reply({ ok: true }, 200, { "set-cookie": deviceCookie(key) });
  } catch {
    return reply({ error: "unavailable", message: "網站暫時沒有回應，請稍後再試。" }, 503);
  }
}

/** A code for the home-screen app, or for a colleague's phone. */
export async function PUT(request: Request) {
  return forPhone(request, async () => {
    const { code, minutes } = await createLoginLink();
    return reply({ code, minutes });
  });
}

export async function DELETE(request: Request) {
  return forPhone(request, async (device) => {
    await revokeDevice(device.id);
    return reply({ ok: true }, 200, { "set-cookie": deviceCookie(null) });
  });
}
