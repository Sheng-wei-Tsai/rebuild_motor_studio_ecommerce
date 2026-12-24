import { fail, json } from "@/lib/booking/http";
import { bearerMatches } from "@/lib/journal/pipeline";
import { StoreError } from "@/lib/store/table";
import { runSync } from "@/lib/sync";

export const maxDuration = 300;

/** Daily (vercel.json), or as often as an outside scheduler calls it with CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("not_configured", 503);
  if (!bearerMatches(request.headers.get("authorization"), secret)) return fail("unauthorized", 401);
  try {
    return json({ ok: true, ...(await runSync(200_000)) });
  } catch (error) {
    if (!(error instanceof StoreError)) console.error("sync failed");
    return fail("unavailable", 503);
  }
}
