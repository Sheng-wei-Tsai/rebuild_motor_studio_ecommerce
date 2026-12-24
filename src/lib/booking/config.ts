import { adminMode } from "@/lib/journal/admin-auth";

export type BookingIntake = { open: true; capacity: number; retentionDays: number } | { open: false };

const positive = (value: string | undefined, max: number) => {
  const text = value?.trim() ?? "";
  return /^\d{1,4}$/.test(text) && Number(text) >= 1 && Number(text) <= max ? Number(text) : null;
};

export const retentionDays = () => positive(process.env.BOOKING_RETENTION_DAYS, 3650);

/**
 * Online requests are accepted only when the shop has decided capacity and
 * retention, and (in production) someone can read, store and erase them.
 */
export function bookingIntake(): BookingIntake {
  const env = process.env;
  const capacity = positive(env.BOOKING_SLOT_CAPACITY, 50);
  const days = retentionDays();
  if (env.BOOKING_ONLINE_ENABLED?.trim() !== "true" || !capacity || !days) return { open: false };
  if (env.NODE_ENV === "production" && !(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && env.CRON_SECRET && adminMode() === "token"))
    return { open: false };
  return { open: true, capacity, retentionDays: days };
}
