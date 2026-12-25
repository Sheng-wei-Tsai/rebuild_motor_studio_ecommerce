import { customerFile } from "@/lib/booking/customer-file";
import { bookingId } from "@/lib/booking/http";
import { requireBookingStore } from "@/lib/booking/store";
import { forAdmin } from "@/lib/journal/admin-http";
import { JournalError } from "@/lib/journal/types";

/** One customer's records as a text file, for a customer who asks for a copy. Needs a fresh passkey check. */
export async function POST(request: Request) {
  return forAdmin(request, async () => {
    const id = bookingId(await request.json().catch(() => null));
    const store = requireBookingStore();
    const visits = id ? await store.customer(id) : [];
    if (visits.length === 0) throw new JournalError("not_found", "找不到這位客人，可能已刪除。");
    return customerFile(visits);
  });
}
