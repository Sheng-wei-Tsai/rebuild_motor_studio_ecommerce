import type { CustomerBooking } from "@/lib/booking";
import type { BookingStore } from "@/lib/booking/store";
import { buildBookingNotice } from "@/lib/line/booking-messages";
import { ownerLineUserIds, pushLineMessage, type LineTransport } from "@/lib/line/client";

const transport: LineTransport = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(4000) });

/**
 * Tells the shop about the booking's current revision. Never throws: the booking
 * is already stored, and anything not marked here is flagged in /admin/bookings.
 */
export async function notifyShop(store: BookingStore, booking: CustomerBooking): Promise<boolean> {
  try {
    const message = buildBookingNotice(booking);
    const sent = await Promise.all(
      ownerLineUserIds().map((id) => pushLineMessage(id, [message], { transport }).then((r) => r.ok, () => false)),
    );
    if (!sent.includes(true)) return false;
    await store.markNotified(booking.id, booking.rev);
    return true;
  } catch {
    console.error("booking notice failed");
    return false;
  }
}
