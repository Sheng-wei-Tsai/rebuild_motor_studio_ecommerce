import { clientKey, createRateLimiter } from "@/lib/check/rate-limit";
import { acceptsDemo } from "@/lib/demo-request";
import { bookingRef, brandName, serviceName, type CustomerBooking } from "@/lib/booking";

const MAX_BODY = 4096;

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store", "referrer-policy": "no-referrer" } });
export const fail = (error: string, status: number, extra = {}) => json({ ok: false, error, ...extra }, status);

/** Same-origin JSON only, small, and rate limited per address. */
export function createReader(limit: number) {
  const allow = createRateLimiter({ limit, windowMs: 600_000, maxKeys: 5000 });
  return async (request: Request): Promise<Record<string, unknown> | Response> => {
    if (!acceptsDemo(request)) return fail("forbidden", 403);
    if (!allow(clientKey(request))) return fail("too_many", 429);
    if (Number(request.headers.get("content-length")) > MAX_BODY) return fail("bad_request", 400);
    const text = await request.text().catch(() => "");
    if (text.length > MAX_BODY) return fail("bad_request", 400);
    try {
      const body: unknown = JSON.parse(text);
      if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
    } catch {
      // Falls through: never log what was sent.
    }
    return fail("bad_request", 400);
  };
}

/** The booking an owner's request is about, or null when it is not an id at all. */
export const bookingId = (body: unknown): string | null => {
  const id = (body as { id?: unknown } | null)?.id;
  return typeof id === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? id : null;
};

export type LinkBooking = { status: "cancelled" } | {
  ref: string;
  rev: number;
  status: Exclude<CustomerBooking["status"], "cancelled">;
  date: string;
  time: string;
  service: string;
  brand: string;
};

/** The customer's view. A cancelled booking shows nothing but that. */
export function linkBooking(b: CustomerBooking): LinkBooking {
  if (b.status === "cancelled") return { status: b.status };
  return { ref: bookingRef(b.id), rev: b.rev, status: b.status, date: b.date, time: b.time, service: serviceName(b.serviceId), brand: brandName(b.brandId) };
}
