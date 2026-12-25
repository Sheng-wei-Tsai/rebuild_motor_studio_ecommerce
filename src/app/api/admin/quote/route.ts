import { fail, json } from "@/lib/booking/http";
import { readCatalog } from "@/lib/guides";
import { checkAdmin } from "@/lib/journal/admin-auth";
import { listBikes, listParts, type QuoteBike, type QuotePart } from "@/lib/quote";

export type QuoteBikes = { ok: true; mode: string; bikes: QuoteBike[] };
export type QuoteParts = { ok: true; parts: QuotePart[] };

/**
 * Reads the factory catalogue for the quote page: the bikes, or the part numbers of one bike.
 * There is no way to send a quote here: it stays in the shop's own browser.
 */
export async function GET(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return fail(auth.status === 503 ? "admin_not_configured" : "unauthorized", auth.status, { mode: auth.mode });
  try {
    const { parts, seriesOf } = await readCatalog();
    const query = new URL(request.url).searchParams;
    const brand = query.get("brand"), model = query.get("model");
    if (!brand && !model) return json({ ok: true, mode: auth.mode, bikes: listBikes(parts, seriesOf) } satisfies QuoteBikes);
    const found = listParts(parts, brand ?? "", model ?? "");
    return found.length ? json({ ok: true, parts: found } satisfies QuoteParts) : fail("not_found", 404);
  } catch {
    console.error("quote catalogue unavailable");
    return fail("unavailable", 502);
  }
}
