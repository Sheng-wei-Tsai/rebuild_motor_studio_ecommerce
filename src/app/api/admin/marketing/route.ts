import { forAdmin } from "@/lib/journal/admin-http";
import { summarizeMarketingEvents } from "@/lib/marketing/event-store";
import { getGoogleReviews, googleReviewsConfig } from "@/lib/marketing/google-reviews";

/** Owner console data. */
export async function GET(request: Request) {
  return forAdmin(request, async ({ mode }) => {
    const [google, events] = await Promise.all([
      getGoogleReviews(),
      // The rest of the console still works before 003_marketing_events.sql has been run.
      summarizeMarketingEvents().catch(() => null),
    ]);
    return { mode, config: googleReviewsConfig(), google, events };
  });
}
