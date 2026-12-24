import { openDays, slotErrors, slotStart, taipeiDay, type BookingDay, type CustomerBooking } from "@/lib/booking";
import { bookingIntake } from "@/lib/booking/config";
import { createReader, fail, json, linkBooking } from "@/lib/booking/http";
import { notifyShop } from "@/lib/booking/notify";
import { getBookingStore, type BookingStore, type ChangeResult } from "@/lib/booking/store";
import { hashBookingToken, isBookingToken } from "@/lib/booking/token";

const read = createReader(120);

async function view(store: BookingStore, booking: CustomerBooking) {
  const canChange =
    booking.status === "reschedule_requested" ||
    ((booking.status === "pending" || booking.status === "confirmed") && slotStart(booking.date, booking.time) > Date.now());
  const intake = bookingIntake();
  let days: BookingDay[] = [];
  if (canChange && intake.open) days = openDays(await store.load(taipeiDay(new Date()), "9999-12-31"), intake.capacity);
  return json({ ok: true, booking: linkBooking(booking), canChange, days });
}

/**
 * The customer's private link. The key arrives in the body, never in a URL, and
 * a wrong, malformed or expired key always gets the same answer.
 */
export async function POST(request: Request) {
  const body = await read(request);
  if (body instanceof Response) return body;
  const store = getBookingStore();
  if (!store) return fail("unavailable", 503);
  if (!isBookingToken(body.token)) return fail("not_found", 404);

  try {
    const tokenHash = await hashBookingToken(body.token);
    if (body.action === "view") {
      const booking = await store.view(tokenHash);
      return booking ? await view(store, booking) : fail("not_found", 404);
    }

    let change: ChangeResult;
    if (body.action === "cancel") change = await store.cancel(tokenHash);
    else if (body.action === "reschedule") {
      const { rev, date, time } = body;
      if (!Number.isInteger(rev) || typeof date !== "string" || typeof time !== "string") return fail("bad_request", 400);
      const intake = bookingIntake();
      if (!intake.open) return fail("phone_only", 503);
      if (Object.keys(slotErrors(date, time)).length > 0) return fail("slot_closed", 400);
      change = await store.reschedule(tokenHash, rev as number, date, time, intake.capacity);
    } else return fail("bad_request", 400);

    const { result, booking } = change;
    if (!booking || result === "not_found") return fail("not_found", 404);
    if (result === "ok") await notifyShop(store, booking);
    if (result === "ok" || result === "unchanged") return json({ ok: true, booking: linkBooking(booking) });
    return fail(result === "full" ? "slot_full" : result, 409);
  } catch {
    console.error("booking link failed");
    return fail("unavailable", 503);
  }
}
