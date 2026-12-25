import { atDesk } from "@/lib/admin/config";
import { ImagePrivacyError } from "@/lib/journal/exif";
import { JournalError } from "@/lib/journal/types";
import { readDevice, renewedCookie, type Device } from "@/lib/post/devices";
import { StoreError } from "@/lib/store/table";

export const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store", ...extra } });

/** The cookie is SameSite=Lax; this also turns away a form or script on another site. */
export function sameSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  return (!site || site === "same-origin") && (!origin || (URL.canParse(origin) && new URL(origin).host === request.headers.get("host")));
}

/** /post is on the desk's own host, so that a script on a public page cannot publish with a phone's cookie. */
export const wrongAddress = (request: Request) =>
  atDesk(request) ? null : reply({ error: "wrong_address", message: "這個網址不能發文。請在 LINE 傳一次「發文」，用新的連結打開。" }, 503);

/** Runs `work` for a signed-in shop phone and turns known problems into sentences. */
export async function forPhone(request: Request, work: (device: Device) => Promise<Response>): Promise<Response> {
  try {
    const elsewhere = wrongAddress(request);
    if (elsewhere) return elsewhere;
    if (request.method !== "GET" && !sameSite(request)) return reply({ error: "forbidden" }, 403);
    const device = await readDevice(request);
    if (!device) return reply({ error: "signed_out", message: "這支手機還沒有登入，或已被停用。" }, 401);
    const res = await work(device);
    const cookie = renewedCookie(request);
    if (cookie && !res.headers.has("set-cookie")) res.headers.set("set-cookie", cookie);
    return res;
  } catch (error) {
    if (error instanceof ImagePrivacyError) return reply({ error: "photo", message: error.message }, 422);
    if (error instanceof JournalError) return reply({ error: error.code, message: error.message }, error.code === "not_found" ? 404 : 409);
    // The phone keeps everything and tries again.
    if (!(error instanceof StoreError)) console.error("post api failed:", error instanceof Error ? error.name : "error");
    return reply({ error: "unavailable", message: "網站暫時沒有回應，資料還在手機裡，請稍後再試。" }, 503);
  }
}
