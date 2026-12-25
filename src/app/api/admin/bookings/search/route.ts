import { requireBookingStore } from "@/lib/booking/store";
import { forAdmin } from "@/lib/journal/admin-http";

/** Finds customers by name, phone, bike or booking number. A POST, so what was typed never sits in a URL or a log. */
export async function POST(request: Request) {
  return forAdmin(request, async () => {
    const body = (await request.json().catch(() => null)) as { q?: unknown } | null;
    const store = requireBookingStore();
    return store.search(typeof body?.q === "string" ? body.q.slice(0, 200) : "");
  });
}
