import { requireBookingStore } from "@/lib/booking/store";
import { forAdmin } from "@/lib/journal/admin-http";

/** More customers than this at once is opening records in bulk. */
const FEW = 5;

/**
 * Finds customers by name, phone, bike or booking number. A POST, so what was typed
 * never sits in a URL or a log. When many fit, only their number is answered: the
 * records themselves need `?all`, a fresh passkey check and an audit line.
 */
export async function POST(request: Request) {
  const all = new URL(request.url).searchParams.has("all");
  return forAdmin(request, async () => {
    const body = (await request.json().catch(() => null)) as { q?: unknown } | null;
    const { customers, more } = await requireBookingStore().search(typeof body?.q === "string" ? body.q.slice(0, 200) : "");
    const held = !all && customers.length > FEW;
    return { count: customers.length, more, held, customers: held ? [] : customers };
  }, all ? { fresh: true, log: "customers.list" } : {});
}
