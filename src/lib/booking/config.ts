import { BOOKING_CONSENT_VERSION } from "@/lib/booking";
import { adminMode } from "@/lib/journal/admin-auth";

/**
 * Online requests are off unless every one of these is true:
 *   - the owner switched them on;
 *   - the owner approved the notice customers agree to, by its exact version, so
 *     a changed notice closes intake again until it has been read;
 *   - in production, someone can store the requests and sign in to read them.
 * Nothing here erases anything: records are kept until the customer asks.
 */
export function bookingOpen(): boolean {
  const env = process.env;
  if (env.BOOKING_ONLINE_ENABLED?.trim() !== "true") return false;
  if (env.BOOKING_NOTICE_APPROVED?.trim() !== BOOKING_CONSENT_VERSION) return false;
  return env.NODE_ENV !== "production" || Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && adminMode() === "token");
}
