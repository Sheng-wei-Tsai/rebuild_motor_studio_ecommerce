// Turns new photos in the shared folder into drafts, and tells the owner.
// Nothing here publishes: the card in LINE still needs its one tap.
//
//   a folder of its own   one post; the folder's name is its sentence
//   loose photos          one post per sitting (no pause longer than an hour)
//
// Every file is claimed in album_items before it is fetched, so two runs at once
// share the work, a run cut short is continued by the next, and a file is never
// imported twice. A batch still being uploaded is left for the next run.

import { createHash } from "node:crypto";
import { albumSource } from "@/lib/import/drive";
import { AlbumError, type AlbumFile, type AlbumSource, type ImportKind } from "@/lib/import/types";
import { ImagePrivacyError } from "@/lib/journal/exif";
import { notifyOwnersOfDraft, notifyOwnersOfVehicle } from "@/lib/journal/pipeline";
import { addPhotoToDraft, appendNoteAndGeneratePreview, getDraft, getOrCreateTodayDraft } from "@/lib/journal/store";
import type { Arrival } from "@/lib/journal/photo";
import { JournalError, MAX_PHOTOS_PER_DRAFT, taipeiDate } from "@/lib/journal/types";
import { type LineTransport } from "@/lib/line/client";
import { onlyOnce } from "@/lib/line/events";
import { table } from "@/lib/store/table";
import { addPhotoToVehicle, createVehicle, getVehicle } from "@/lib/vehicles/store";

type Item = {
  file_key: string; batch_key: string; kind: ImportKind; draft_id: string | null;
  state: "working" | "done" | "skipped"; reason: string; lease_until: string; created_at: string;
};
const items = table<Item>("album_items", [["file_key"]]);

const SETTLE_MS = 5 * 60_000;
const PAUSE_MS = 60 * 60_000;
const LEASE_MS = 3 * 60_000;
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);

export type Batch = { key: string; kind: ImportKind; caption: string; files: AlbumFile[] };

export function groupFiles(files: AlbumFile[]): Batch[] {
  const batches = new Map<string, Batch>();
  const loose = files.filter((f) => !f.folder).sort((a, b) => a.addedAt - b.addedAt || a.key.localeCompare(b.key));
  const open = new Map<ImportKind, { batch: Batch; last: number }>();
  for (const f of loose) {
    let current = open.get(f.kind);
    if (!current || f.addedAt - current.last > PAUSE_MS) {
      const batch: Batch = { key: `${f.kind}:${f.key}`, kind: f.kind, caption: "", files: [] };
      batches.set(batch.key, batch);
      current = { batch, last: f.addedAt };
      open.set(f.kind, current);
    }
    current.batch.files.push(f);
    current.last = f.addedAt;
  }
  for (const f of files.filter((f) => f.folder)) {
    const key = `${f.kind}:folder:${f.folder!.id}`;
    if (!batches.has(key)) batches.set(key, { key, kind: f.kind, caption: f.folder!.caption, files: [] });
    batches.get(key)!.files.push(f);
  }
  for (const b of batches.values()) b.files.sort((a, z) => a.takenAt - z.takenAt || a.key.localeCompare(z.key));
  return [...batches.values()];
}

export type ImportResult = { configured: boolean; drafts: number; photos: number; skipped: number; waiting: number; error?: string };

export async function runImport(options: { budgetMs: number; source?: AlbumSource | null; transport?: LineTransport; now?: number }): Promise<ImportResult> {
  const source = options.source === undefined ? albumSource() : options.source;
  const result: ImportResult = { configured: source !== null, drafts: 0, photos: 0, skipped: 0, waiting: 0 };
  if (!source) return result;
  const deadline = Date.now() + options.budgetMs;
  const now = options.now ?? Date.now();
  let batches: Batch[];
  try {
    batches = groupFiles(await source.list());
  } catch (error) {
    if (!(error instanceof AlbumError)) console.error("album list failed:", error instanceof Error ? error.name : "error");
    return { ...result, error: error instanceof AlbumError ? error.message : "共用資料夾暫時讀不到，下次會再試。" };
  }
  const seen = new Map<string, Item>();
  const keys = batches.flatMap((b) => b.files.map((f) => f.key));
  for (let i = 0; i < keys.length; i += 200) for (const row of await items.find({ file_key: { in: keys.slice(i, i + 200) } })) seen.set(row.file_key, row);

  for (const batch of batches) {
    const isNew = (f: AlbumFile) => {
      const row = seen.get(f.key);
      return !row || (row.state === "working" && Date.parse(row.lease_until) < Date.now());
    };
    const fresh = batch.files.filter(isNew);
    const rows = batch.files.map((f) => seen.get(f.key)).filter((r): r is Item => r !== undefined);
    const earlier = [...new Set(rows.map((r) => r.draft_id).filter((id): id is string => id !== null))];
    if (!fresh.length) {
      // Everything was fetched, but the server may have stopped before it told anyone.
      const settled = rows.every((r) => r.state !== "working") && rows.some((r) => Date.now() - Date.parse(r.created_at) < DAY);
      if (settled) await (await existingDraft(batch, earlier))?.announce(options.transport);
      continue;
    }
    if (now - Math.max(...fresh.map((f) => f.addedAt)) < SETTLE_MS) {
      result.waiting++;
      continue;
    }
    if (Date.now() > deadline) break;
    await importBatch(batch, fresh, earlier, source, deadline, result, options.transport);
  }
  return result;
}

export function importNews(r: ImportResult): string {
  if (!r.configured) return "還沒有設定共用資料夾。";
  if (r.error) return `⚠️ ${r.error}`;
  const parts = [
    r.photos ? `收進 ${r.photos} 張照片，做成 ${r.drafts} 份草稿，預覽卡片會傳到 LINE。` : "",
    r.skipped ? `有 ${r.skipped} 張讀不到或太大，沒有收。` : "",
    r.waiting ? "還有照片剛放進資料夾，等五分鐘確定傳完再收。" : "",
  ].filter(Boolean);
  return parts.join("\n") || "共用資料夾沒有新照片。";
}

async function importBatch(batch: Batch, fresh: AlbumFile[], earlier: string[], source: AlbumSource, deadline: number, result: ImportResult, transport?: LineTransport) {
  const target = (await existingDraft(batch, earlier)) ?? (await newDraft(batch, fresh, earlier.length > 0));
  let added = 0;
  let finished = true;
  for (const [index, file] of fresh.entries()) {
    if (Date.now() > deadline) {
      finished = false;
      break;
    }
    if (!(await claim(file, batch.key, target.id))) continue;
    let state: Item["state"] = "done";
    let reason = "";
    try {
      const arrival = { sourceKey: file.key, sentAt: file.takenAt, setId: short(batch.key), setIndex: index };
      await target.add(await source.download(file), arrival);
      added++;
    } catch (error) {
      const final = error instanceof AlbumError || error instanceof ImagePrivacyError || error instanceof JournalError;
      if (!final) {
        // A network problem: the claim runs out and the next run tries again.
        console.error("album photo failed:", error instanceof Error ? error.name : "error");
        finished = false;
        continue;
      }
      state = "skipped";
      reason = (error as Error).message.slice(0, 200);
      result.skipped++;
    }
    await items.update({ file_key: file.key }, { state, reason, lease_until: iso(Date.now()) });
  }
  result.photos += added;
  if (added) result.drafts++;
  if (finished && added) await target.announce(transport);
}

async function claim(file: AlbumFile, batchKey: string, draftId: string): Promise<boolean> {
  const lease = iso(Date.now() + LEASE_MS);
  if (await items.insert({ file_key: file.key, batch_key: batchKey, kind: file.kind, draft_id: draftId, state: "working", reason: "", lease_until: lease, created_at: iso(Date.now()) })) return true;
  return (await items.update({ file_key: file.key, state: "working", lease_until: { lt: iso(Date.now()) } }, { draft_id: draftId, lease_until: lease })).length > 0;
}

type Target = {
  id: string;
  add(photo: { data: Buffer; mimeType: string }, arrival: Arrival): Promise<unknown>;
  announce(transport?: LineTransport): Promise<void>;
};

// Each announcement happens once per number of photos, whoever gets there first.
const journalTarget = (id: string, caption: string): Target => ({
  id,
  add: (photo, arrival) => addPhotoToDraft(id, photo, arrival),
  async announce(transport) {
    const now = await getDraft(id);
    if (now?.photos.length && (await onlyOnce(`album:${id}:${now.photos.length}`))) await notifyOwnersOfDraft(await appendNoteAndGeneratePreview(id, caption), transport);
  },
});
const vehicleTarget = (id: string): Target => ({
  id,
  add: (photo, arrival) => addPhotoToVehicle(id, photo, arrival),
  async announce(transport) {
    const now = await getVehicle(id);
    if (now?.photos.length && (await onlyOnce(`album:${id}:${now.photos.length}`))) await notifyOwnersOfVehicle(now, transport);
  },
});

/** The draft this batch already has, while it is still a draft with room. */
async function existingDraft(batch: Batch, ids: string[]): Promise<Target | null> {
  for (const id of ids) {
    if (batch.kind === "journal") {
      const d = await getDraft(id);
      if (d && (d.status === "collecting" || d.status === "preview_ready") && d.photos.length < MAX_PHOTOS_PER_DRAFT) return journalTarget(id, batch.caption);
    } else {
      const v = await getVehicle(id);
      if (v?.status === "draft" && v.photos.length < MAX_PHOTOS_PER_DRAFT) return vehicleTarget(id);
    }
  }
  return null;
}

/** Ids follow from the batch, so two runs at once make one draft. `again`: the first draft was already published. */
async function newDraft(batch: Batch, fresh: AlbumFile[], again: boolean): Promise<Target> {
  const seed = short(`${batch.key}|${again ? fresh[0].key : ""}`);
  const ownerRef = `album:${seed}`;
  if (batch.kind === "journal") {
    const { id } = await getOrCreateTodayDraft({ source: "album", ownerRef, batchDate: taipeiDate(new Date(fresh[0].takenAt)) });
    return journalTarget(id, batch.caption);
  }
  const { id } = await createVehicle({ kind: batch.kind, source: "album", ownerRef, text: batch.caption, id: `${batch.kind === "used" ? "u" : "n"}-${seed}` });
  return vehicleTarget(id);
}
