// What each member of staff is working on in LINE. Photos arrive without a
// label, so this decides where they go: to the bike being listed, or, by
// default, to the day's journal draft. Keyed per person, so two people working
// at once never touch each other's drafts.

import { table } from "@/lib/store/table";

export type Session = {
  owner_ref: string; vehicle_id: string | null; since: number; last_note_at: number;
  pending_text: string; shown: string; touched_at: number;
};
const sessions = table<Session>("line_sessions", [["owner_ref"]]);

/** A bike left alone this long stops collecting photos. The draft itself stays. */
export const VEHICLE_IDLE_MS = 30 * 60_000;
/** A pause longer than this starts a new batch of photos. */
export const BATCH_GAP_MS = 15 * 60_000;

export async function getSession(ownerRef: string): Promise<Session> {
  const [row] = await sessions.find({ owner_ref: ownerRef });
  const s = row ?? { owner_ref: ownerRef, vehicle_id: null, since: 0, last_note_at: 0, pending_text: "", shown: "", touched_at: 0 };
  return { ...s, since: Number(s.since), last_note_at: Number(s.last_note_at), touched_at: Number(s.touched_at) };
}

export async function saveSession(ownerRef: string, patch: Partial<Omit<Session, "owner_ref">>): Promise<void> {
  if ((await sessions.update({ owner_ref: ownerRef }, patch)).length) return;
  const fresh = { ...(await getSession(ownerRef)), ...patch };
  if (!(await sessions.insert(fresh))) await sessions.update({ owner_ref: ownerRef }, patch);
}

/** Hands over the sentence that was waiting for an answer, to one caller only. */
export async function takePending(ownerRef: string): Promise<string> {
  const { pending_text } = await getSession(ownerRef);
  if (!pending_text) return "";
  return (await sessions.update({ owner_ref: ownerRef, pending_text }, { pending_text: "" })).length ? pending_text : "";
}
