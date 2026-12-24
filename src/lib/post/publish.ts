// The last step, shared by LINE, the phone page and the console: the website
// first, then Instagram if it was asked for. A problem with Instagram is
// reported, but can never hold back or undo the website.

import { instagramReady } from "@/lib/instagram/account";
import type { Fetch } from "@/lib/instagram/client";
import type { PostKind } from "@/lib/instagram/content";
import { getJob, instagramNews, markTold, requestInstagram, runInstagram } from "@/lib/instagram/queue";
import { publishDraft } from "@/lib/journal/store";
import type { JournalDraft } from "@/lib/journal/types";
import { publishVehicle } from "@/lib/vehicles/store";
import type { Vehicle } from "@/lib/vehicles/types";

type Options = { instagram?: boolean; seen?: string; confirmPrivacy?: boolean };

export async function publishJournal(id: string, options: Options): Promise<JournalDraft> {
  const instagram = Boolean(options.instagram) && instagramReady();
  const draft = await publishDraft(id, { confirmPrivacy: options.confirmPrivacy, seen: options.seen, scheduleInstagram: instagram });
  if (instagram) await queue("journal", id);
  return draft;
}

export async function publishBike(id: string, options: Options): Promise<Vehicle> {
  const instagram = Boolean(options.instagram) && instagramReady();
  const vehicle = await publishVehicle(id, { confirmPrivacy: options.confirmPrivacy, seen: options.seen, instagram });
  if (instagram) await queue("vehicle", id);
  return vehicle;
}

async function queue(kind: PostKind, id: string) {
  // The article is already marked "pending", so the next sweep finds it if this fails.
  await requestInstagram(kind, id).catch(() => console.error("instagram queue failed"));
}

/** Tries now, for someone who is waiting, and says how it went. */
export async function postToInstagram(kind: PostKind, id: string, options: { budgetMs: number; fetch?: Fetch; pause?: (ms: number) => Promise<void> }): Promise<string> {
  if (!instagramReady()) return "📣 還沒有連結 Instagram，這次只發到官網。";
  try {
    const [ran] = await runInstagram({ ...options, only: { kind, id } });
    const job = ran ?? (await getJob(kind, id));
    if (job?.status === "failed") await markTold(job);
    return instagramNews(job);
  } catch {
    return "📣 IG 稍後會自動再試，官網不受影響。";
  }
}
