import { retentionDays } from "@/lib/booking/config";
import { getBookingStore } from "@/lib/booking/store";

/**
 * Erases contact details of finished bookings. Runs whether or not intake is
 * open. Null means the shop has not chosen the number of days, or there is no database.
 */
export async function purgeExpiredBookings(): Promise<number | null> {
  const days = retentionDays();
  const store = getBookingStore();
  return days && store ? store.purge(days) : null;
}
