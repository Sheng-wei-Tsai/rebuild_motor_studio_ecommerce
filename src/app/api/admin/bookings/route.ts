import { bookingOpen } from "@/lib/booking/config";
import { bookingId, fail, json } from "@/lib/booking/http";
import { notifyShop } from "@/lib/booking/notify";
import { getBookingStore, OWNER_ACTIONS, type OwnerAction } from "@/lib/booking/store";
import { forAdmin } from "@/lib/journal/admin-http";
import { ownerLineUserIds } from "@/lib/line/client";

const isAction = (value: unknown): value is OwnerAction => typeof value === "string" && Object.hasOwn(OWNER_ACTIONS, value);

/** The working list with contact details: open bookings and the last 30 days, never the whole history. */
export async function GET(request: Request) {
  return forAdmin(request, async (who) => {
    const settings = {
      mode: who.mode,
      intakeOpen: bookingOpen(),
      lineReady: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN && ownerLineUserIds().length > 0),
    };
    const store = getBookingStore();
    try {
      if (!store) return fail("storage", 502, settings);
      return json({ ...settings, ...(await store.list()) });
    } catch {
      console.error("booking list failed");
      return fail("storage", 502, settings);
    }
  });
}

export async function POST(request: Request) {
  return forAdmin(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { rev, action } = body ?? {};
    const id = bookingId(body);
    if (!id || !Number.isInteger(rev)) return fail("bad_request", 400);
    if (action !== "notify" && !isAction(action)) return fail("bad_request", 400);
    const store = getBookingStore();
    if (!store) return fail("storage", 502);

    try {
      if (action === "notify") {
        const booking = (await store.list()).bookings.find((b) => b.id === id);
        return booking ? json({ ok: true, notified: await notifyShop(store, booking) }) : fail("not_found", 404);
      }
      const { result } = await store.act(id, rev as number, action);
      if (result === "ok" || result === "unchanged") return json({ ok: true, result });
      return fail(result, result === "not_found" ? 404 : 409);
    } catch {
      console.error("booking action failed");
      return fail("storage", 502);
    }
  });
}
