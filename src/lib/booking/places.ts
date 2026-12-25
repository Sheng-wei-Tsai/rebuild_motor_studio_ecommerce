import { openDays, taipeiDay, type BookingDay } from "@/lib/booking";
import { bookingOpen } from "./config";
import { getBookingStore } from "./store";

/**
 * The days with room left, for the public booking page. Null means phone only: intake
 * closed or database unreachable. This is all a page may read from the bookings: it
 * holds dates, times and how many places are left, and nothing about anybody.
 */
export async function onlineDays(): Promise<BookingDay[] | null> {
  const store = getBookingStore();
  if (!bookingOpen() || !store) return null;
  try {
    return openDays(await store.load(taipeiDay(new Date()), "9999-12-31"));
  } catch {
    console.error("booking availability failed");
    return null;
  }
}
