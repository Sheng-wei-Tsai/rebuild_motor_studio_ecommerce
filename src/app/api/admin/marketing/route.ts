import { checkAdmin } from "@/lib/journal/admin-auth";
import { summarizeMarketingEvents } from "@/lib/marketing/event-store";
import { getGoogleReviews, googleReviewsConfig } from "@/lib/marketing/google-reviews";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** Owner console data. Sign-in is shared with /api/admin/journal. */
export async function GET(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return json({ error: auth.status === 503 ? "JOURNAL_ADMIN_TOKEN is not configured" : "unauthorized", mode: auth.mode }, auth.status);
  const [google, events] = await Promise.all([
    getGoogleReviews(),
    // The rest of the console still works before 003_marketing_events.sql has been run.
    summarizeMarketingEvents().catch(() => null),
  ]);
  return json({ mode: auth.mode, config: googleReviewsConfig(), google, events });
}
