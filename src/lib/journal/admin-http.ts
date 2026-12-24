import { checkAdmin, writeAllowed } from "@/lib/journal/admin-auth";
import { ImagePrivacyError } from "@/lib/journal/exif";
import { JournalError } from "@/lib/journal/types";
import { StoreError } from "@/lib/store/table";

export const adminJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** The same sign-in as /admin/journal, for the other owner pages. */
export async function forAdmin(request: Request, work: (mode: string) => Promise<unknown>): Promise<Response> {
  const auth = checkAdmin(request);
  if (!auth.ok) return adminJson({ error: auth.status === 503 ? "JOURNAL_ADMIN_TOKEN is not configured" : "unauthorized", mode: auth.mode }, auth.status);
  if (request.method !== "GET" && !writeAllowed(request, auth)) return adminJson({ error: "forbidden" }, 403);
  try {
    return adminJson(await work(auth.mode));
  } catch (error) {
    if (error instanceof ImagePrivacyError) return adminJson({ error: error.message }, 422);
    if (error instanceof JournalError) return adminJson({ error: error.message, code: error.code }, error.code === "not_found" ? 404 : 409);
    if (error instanceof StoreError) return adminJson({ error: "資料庫暫時沒有回應，請稍後再試。" }, 503);
    throw error;
  }
}
