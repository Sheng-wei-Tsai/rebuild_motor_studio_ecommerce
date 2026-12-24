import { fail, json } from "@/lib/booking/http";
import { purgeExpiredBookings } from "@/lib/booking/retention";
import { bearerMatches } from "@/lib/journal/pipeline";

/** Daily (vercel.json). Vercel sends CRON_SECRET as the bearer token. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("not_configured", 503);
  if (!bearerMatches(request.headers.get("authorization"), secret)) return fail("unauthorized", 401);
  try {
    const purged = await purgeExpiredBookings();
    return purged === null ? fail("not_configured", 503) : json({ ok: true, purged });
  } catch {
    console.error("booking retention failed");
    return fail("unavailable", 503);
  }
}
