import { bookingIntake } from "@/lib/booking/config";
import { fail, json } from "@/lib/booking/http";
import { notifyShop } from "@/lib/booking/notify";
import { getBookingStore, OWNER_ACTIONS, type OwnerAction } from "@/lib/booking/store";
import { checkAdmin, writeAllowed, type AdminAuth } from "@/lib/journal/admin-auth";
import { ownerLineUserIds } from "@/lib/line/client";

const denied = (auth: AdminAuth & { ok: false }) => fail(auth.status === 503 ? "admin_not_configured" : "unauthorized", auth.status, { mode: auth.mode });
const isAction = (value: unknown): value is OwnerAction => typeof value === "string" && Object.hasOwn(OWNER_ACTIONS, value);

/** Owner console data, including contact details. Sign-in is shared with /api/admin/journal. */
export async function GET(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return denied(auth);
  const store = getBookingStore();
  const settings = {
    mode: auth.mode,
    intakeOpen: bookingIntake().open,
    lineReady: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN && ownerLineUserIds().length > 0),
  };
  try {
    if (!store) return fail("storage", 502, settings);
    return json({ ...settings, ...(await store.list()) });
  } catch {
    console.error("booking list failed");
    return fail("storage", 502, settings);
  }
}

export async function POST(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return denied(auth);
  if (!writeAllowed(request, auth)) return fail("forbidden", 403);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const { id, rev, action } = body ?? {};
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id) || !Number.isInteger(rev)) return fail("bad_request", 400);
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
}
