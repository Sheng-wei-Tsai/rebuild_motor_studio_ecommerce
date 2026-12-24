import { fail, json } from "@/lib/booking/http";
import { bearerMatches } from "@/lib/journal/pipeline";
import { checkSources } from "@/lib/manuals/check";
import { library } from "@/lib/manuals/library";
import { getManualStore } from "@/lib/manuals/store";

export const maxDuration = 60;

/** Daily. Looks at the sources checked longest ago and flags the ones that moved.
 *  It never changes a stored value: see docs/service-manuals.md. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("not_configured", 503);
  if (!bearerMatches(request.headers.get("authorization"), secret)) return fail("unauthorized", 401);
  const store = getManualStore();
  if (!store) return fail("not_configured", 503);
  try {
    const summary = await checkSources(library.sources, await store.states(), (rows) => store.saveChecks(rows));
    return json({ ok: true, ...summary });
  } catch {
    console.error("manual source check failed");
    return fail("unavailable", 503);
  }
}
