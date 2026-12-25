import { bikeFields, contactFields } from "@/lib/booking";
import { bookingId } from "@/lib/booking/http";
import { requireBookingStore, type CorrectResult } from "@/lib/booking/store";
import { adminJson, forAdmin } from "@/lib/journal/admin-http";
import { JournalError } from "@/lib/journal/types";

type Raw = Record<string, unknown>;
const object = (value: unknown): Raw | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : null);

/**
 * Corrects a customer: `customer` is the name and phone on all their visits, `visit`
 * the bike and note of one. The audit line keeps the booking's id, never a value.
 */
export async function POST(request: Request) {
  const body = object(await request.json().catch(() => null));
  const id = bookingId(body);
  return forAdmin(request, async () => {
    const customer = object(body?.customer);
    const visit = object(body?.visit);
    const visits = body?.visits;
    if (!id || typeof visits !== "number" || !Number.isInteger(visits) || !customer === !visit) throw new JournalError("not_found", "找不到這位客人，可能已刪除。");

    let answer: CorrectResult;
    if (customer) {
      const { value, fieldErrors } = contactFields(customer);
      if (Object.keys(fieldErrors).length > 0) return adminJson({ error: Object.values(fieldErrors).join("、") }, 400);
      answer = await requireBookingStore().correctCustomer(id, visits, value, Number.isInteger(body?.join) ? (body!.join as number) : undefined);
    } else {
      const { value, fieldErrors } = bikeFields(visit!);
      if (Object.keys(fieldErrors).length > 0) return adminJson({ error: Object.values(fieldErrors).join("、") }, 400);
      answer = await requireBookingStore().correctVisit(id, visits, value);
    }
    if (answer.result === "not_found") throw new JournalError("not_found", "找不到這位客人，可能已刪除。");
    if (answer.result === "changed") throw new JournalError("invalid_state", "這位客人的紀錄剛有變動，還沒更正。請重新查一次再改。");
    // Not an error to hide: the shop has to see whose number this is, and agree.
    if (answer.result === "joins") return adminJson({ error: "這支電話已經有別的紀錄，還沒更正。", code: "joins", others: answer.others, names: answer.names }, 409);
    return { ok: true };
  }, { fresh: true, log: "customers.correct", about: id ?? undefined });
}
