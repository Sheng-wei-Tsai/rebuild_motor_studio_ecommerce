import { record } from "@/lib/admin/audit";
import { isFresh } from "@/lib/admin/sessions";
import { checkAdmin, writeAllowed, type Admin } from "@/lib/journal/admin-auth";
import { ImagePrivacyError } from "@/lib/journal/exif";
import { JournalError } from "@/lib/journal/types";
import { StoreError } from "@/lib/store/table";

export const adminJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

export type AdminOptions = {
  /**
   * Needs a passkey check from the last five minutes: for exports, deletions,
   * changes to who may sign in, and opening customer records in bulk. Without one
   * the answer is 403 with code "fresh_passkey". `adminFetch` (components/admin/api)
   * then asks the person and sends the request again.
   */
  fresh?: boolean;
  /** Written to the audit log before `work` runs, e.g. "customers.export". No line, no work. */
  log?: string;
  /** The internal id the log line is about: a phone, a person, a record. */
  about?: string;
};

/**
 * The one guard for owner APIs: signed in, on the right address, and for changes a
 * JSON request from our own page. `work` returns the JSON body, or a whole Response.
 */
export async function forAdmin(request: Request, work: (who: Admin) => Promise<unknown>, { fresh, log, about }: AdminOptions = {}): Promise<Response> {
  const auth = await checkAdmin(request);
  if (!auth.ok) return adminJson({ ok: false, error: auth.error, mode: auth.mode }, auth.status);
  if (request.method !== "GET" && !writeAllowed(request)) return adminJson({ ok: false, error: "forbidden" }, 403);
  if (fresh && !isFresh(auth)) return adminJson({ ok: false, error: "請再確認一次是你本人。", code: "fresh_passkey", mode: auth.mode }, 403);
  try {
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
