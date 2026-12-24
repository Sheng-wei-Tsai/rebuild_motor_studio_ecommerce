import { BOOKING_CONSENT_VERSION, validateBookingRequest } from "@/lib/booking";
import { bookingIntake } from "@/lib/booking/config";
import { createReader, fail, json, linkBooking } from "@/lib/booking/http";
import { notifyShop } from "@/lib/booking/notify";
import { getBookingStore } from "@/lib/booking/store";
import { hashBookingToken, isBookingToken } from "@/lib/booking/token";

const read = createReader(10);

/** Stores a booking request. `ok: true` is sent only after the write succeeded. */
export async function POST(request: Request) {
  const body = await read(request);
  if (body instanceof Response) return body;
  const intake = bookingIntake();
  const store = getBookingStore();
  if (!intake.open || !store) return fail("phone_only", 503);
  if (!isBookingToken(body.token)) return fail("bad_request", 400);
  const checked = validateBookingRequest(body);
  if (!checked.ok) return fail("invalid", 400, { fieldErrors: checked.fieldErrors });

  try {
    const tokenHash = await hashBookingToken(body.token);
    const { result, booking } = await store.create({ ...checked.value, tokenHash, consentVersion: BOOKING_CONSENT_VERSION }, intake.capacity);
    if (result === "full" || !booking) return fail("slot_full", 409);
    if (result === "created") await notifyShop(store, booking);
    return json({ ok: true, booking: linkBooking(booking) }, result === "created" ? 201 : 200);
  } catch {
    console.error("booking create failed");
    return fail("unavailable", 503);
  }
}
