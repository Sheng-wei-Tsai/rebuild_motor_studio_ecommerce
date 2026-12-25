import { record } from "@/lib/admin/audit";
import { allowed } from "@/lib/admin/limits";
import { askForPasskey, checkPasskey, forgetCeremony } from "@/lib/admin/passkeys";
import { isFresh } from "@/lib/admin/sessions";
import { checkAdmin, writeAllowed, type Admin } from "@/lib/journal/admin-auth";
import { ImagePrivacyError } from "@/lib/journal/exif";
import { JournalError } from "@/lib/journal/types";
import { StoreError } from "@/lib/store/table";

export const adminJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

export type AdminOptions = {
  /**
   * Needs a passkey check from the last five minutes: for exports, deletions and
   * opening customer records in bulk. Without one the answer is 403 with code
   * "fresh_passkey". `adminFetch` (components/admin/api) then asks the person and
   * sends the request again.
   */
  fresh?: boolean;
  /**
   * Needs a passkey check made for this one request, however recent the last one is:
   * for changes to who may sign in. `act` is the whole change in words the server
   * made itself; the check is good for that and nothing else, once. Without an
   * `answer` the reply is 403 with code "confirm_passkey" and what the phone must
   * sign. `adminFetch` asks, and sends the same request again with the answer in it.
   */
  confirm?: { act: string; answer: unknown };
  /** Written to the audit log before `work` runs, e.g. "customers.export". No line, no work. */
  log?: string;
  /** The internal id the log line is about: a phone, a person, a record. */
  about?: string;
};

/**
 * The one guard for owner APIs: signed in, on the right address, and for changes a
 * JSON request from our own page. `work` returns the JSON body, or a whole Response.
 */
export async function forAdmin(request: Request, work: (who: Admin) => Promise<unknown>, { fresh, confirm, log, about }: AdminOptions = {}): Promise<Response> {
  const auth = await checkAdmin(request);
  if (!auth.ok) return adminJson({ ok: false, error: auth.error, mode: auth.mode }, auth.status);
  if (request.method !== "GET" && !writeAllowed(request)) return adminJson({ ok: false, error: "forbidden" }, 403);
  if (fresh && !isFresh(auth)) return adminJson({ ok: false, error: "請再確認一次是你本人。", code: "fresh_passkey", mode: auth.mode }, 403);
  try {
    if (confirm) {
      if (auth.mode === "demo") return adminJson({ ok: false, error: "示範模式不能改名單。" }, 409);
      const refuse = (body: object, status: number, cookie: string) => {
        const res = adminJson({ ok: false, ...body }, status);
        res.headers.append("set-cookie", cookie);
        return res;
      };
      if (!confirm.answer) {
        if (!(await allowed("ask", request))) return adminJson({ ok: false, error: "試太多次了，請等 10 分鐘再試。" }, 429);
        const { options, cookie } = await askForPasskey(auth, confirm.act);
        return refuse({ error: "請確認是你本人。", code: "confirm_passkey", options }, 403, cookie);
      }
      if (!(await checkPasskey(request, confirm.answer, auth, confirm.act))) return refuse({ error: "沒有確認成功，所以沒有改。請再試一次。" }, 403, forgetCeremony());
    }
    if (log) await record(log, { person: auth.person.id, passkey: auth.device.id, about });
    const result = await work(auth);
    return result instanceof Response ? result : adminJson(result);
  } catch (error) {
    if (error instanceof ImagePrivacyError) return adminJson({ error: error.message }, 422);
    if (error instanceof JournalError) return adminJson({ error: error.message, code: error.code }, error.code === "not_found" ? 404 : 409);
    if (error instanceof StoreError) return adminJson({ error: "資料庫暫時沒有回應，請稍後再試。" }, 503);
    throw error;
  }
}
