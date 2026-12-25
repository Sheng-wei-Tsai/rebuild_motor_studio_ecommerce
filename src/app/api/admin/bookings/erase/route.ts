import { bookingId } from "@/lib/booking/http";
import { requireBookingStore } from "@/lib/booking/store";
import { forAdmin } from "@/lib/journal/admin-http";
import { JournalError } from "@/lib/journal/types";

/** Erases one customer for good, because they asked. The audit line keeps the booking's id, nothing about the person. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { visits?: unknown } | null;
  const id = bookingId(body);
  return forAdmin(request, async () => {
    const { result, erased } = id && Number.isInteger(body?.visits) ? await requireBookingStore().erase(id, body!.visits as number) : { result: "not_found" as const };
    if (result === "not_found") throw new JournalError("not_found", "找不到這位客人，可能已刪除。");
    if (result === "changed") throw new JournalError("invalid_state", "這位客人的紀錄剛有變動，還沒刪除。請重新查一次再決定。");
    return { ok: true, erased };
  }, { fresh: true, log: "customers.erase", about: id ?? undefined });
}
