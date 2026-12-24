// The ledger of LINE deliveries. LINE may send the same event more than once,
// and may send it again while the first is still being handled. An event is
// therefore claimed, worked on, and only then marked done. If a server dies
// half way, the claim runs out and the next delivery or sweep picks it up.

import { table } from "@/lib/store/table";

/** Enough to fetch a photo again. Never message text. */
export type PhotoRef = { messageId: string; sentAt: number; setId?: string; setIndex?: number; setTotal?: number };

type Row = {
  webhook_event_id: string; event_type: string; source_user_id: string | null; received_at: string;
  state: "working" | "done" | "failed"; lease_until: string; attempts: number; photo: PhotoRef | null; batch_id: string | null;
};
const events = table<Row>("line_webhook_events", [["webhook_event_id"]]);

const LEASE_MS = 90_000;
const MAX_ATTEMPTS = 4;
const KEEP_DAYS = 30;
const iso = (ms: number) => new Date(ms).toISOString();

export type Claim = "mine" | "done" | "busy";

export async function claimEvent(id: string, type: string, userId: string | null, photo: PhotoRef | null): Promise<Claim> {
  const fresh = await events.insert({
    webhook_event_id: id, event_type: type, source_user_id: userId, received_at: iso(Date.now()),
    state: "working", lease_until: iso(Date.now() + LEASE_MS), attempts: 1, photo, batch_id: photo?.setId ?? null,
  });
  if (fresh) return "mine";
  const taken = await events.update({ webhook_event_id: id, state: "working", lease_until: { lt: iso(Date.now()) } }, { lease_until: iso(Date.now() + LEASE_MS) });
  if (taken.length) return "mine";
  const [row] = await events.find({ webhook_event_id: id });
  return row?.state === "working" ? "busy" : "done";
}

export async function finishEvent(id: string, ok = true) {
  await events.update({ webhook_event_id: id }, { state: ok ? "done" : "failed" });
}

/** True for exactly one caller: used to answer a batch of photos once. */
export async function onlyOnce(key: string): Promise<boolean> {
  return events.insert({ webhook_event_id: key, event_type: "once", source_user_id: null, received_at: iso(Date.now()), state: "done", lease_until: iso(Date.now()), attempts: 1, photo: null, batch_id: null });
}

/** null while photos of the batch are still on their way, in whatever order they come. */
export async function batchResult(setId: string, total: number): Promise<{ failed: number } | null> {
  const rows = await events.find({ batch_id: setId });
  if (rows.length < total || rows.some((r) => r.state === "working")) return null;
  return { failed: rows.filter((r) => r.state === "failed").length };
}

/** Photos another server is storing right now. */
export async function photosInFlight(userId: string): Promise<number> {
  return (await events.find({ source_user_id: userId, state: "working", photo: { not: null }, lease_until: { gt: iso(Date.now()) } })).length;
}

export type StuckPhoto = { id: string; userId: string; photo: PhotoRef };

/** Photos whose server died before they were stored. LINE keeps them for a while, so they can still be fetched. */
export async function claimStuckPhotos(userId?: string): Promise<StuckPhoto[]> {
  const rows = await events.find({ state: "working", lease_until: { lt: iso(Date.now()) }, photo: { not: null }, ...(userId ? { source_user_id: userId } : {}) }, { limit: 20 });
  const out: StuckPhoto[] = [];
  for (const r of rows) {
    const next = r.attempts >= MAX_ATTEMPTS ? { state: "failed" as const } : { lease_until: iso(Date.now() + LEASE_MS), attempts: r.attempts + 1 };
    const [mine] = await events.update({ webhook_event_id: r.webhook_event_id, state: "working", attempts: r.attempts }, next);
    if (mine?.state === "working" && r.source_user_id && r.photo) out.push({ id: r.webhook_event_id, userId: r.source_user_id, photo: r.photo });
  }
  return out;
}

export async function forgetOldEvents() {
  await events.remove({ received_at: { lt: iso(Date.now() - KEEP_DAYS * 86_400_000) } });
}
