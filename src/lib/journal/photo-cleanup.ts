// Files in storage that no photo uses any more: an upload cut off half way, or a
// removal storage did not answer. Run by hand with scripts/photo-cleanup.ts.
// It reports first; only `remove` deletes, and then asks again for every file.

import { JOURNAL_BUCKET, pathsInUse } from "@/lib/journal/blobs";
import { database, StoreError } from "@/lib/store/table";

/** Names this site gives its files. Anything else is somebody else's and is never deleted. */
const OURS = /(^|\/)jp_[0-9a-f]{32}\.(jpg|png|webp)$/;
export const MIN_DAYS = 7;
const PAGE = 1000;

export type Sweep = { files: number; bytes: number; inUse: number; tooNew: number; unknown: string[]; orphans: string[]; orphanBytes: number; deleted: number };

export async function sweepPhotos({ days, remove = false }: { days: number; remove?: boolean }): Promise<Sweep> {
  if (!Number.isInteger(days) || days < MIN_DAYS) throw new Error(`days must be a whole number, at least ${MIN_DAYS}`);
  const db = database();
  if (!db) throw new Error("no database configured");
  const bucket = db.storage.from(JOURNAL_BUCKET);
  const files: { path: string; at: number; size: number }[] = [];
  const folders = [""];
  for (let folder; (folder = folders.pop()) !== undefined; )
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await bucket.list(folder, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
      if (error || !data) throw new StoreError(JOURNAL_BUCKET);
      for (const item of data) {
        const path = folder ? `${folder}/${item.name}` : item.name;
        if (item.id === null) folders.push(path);
        // A date that cannot be read counts as new.
        else files.push({ path, at: Date.parse(item.created_at ?? "") || Date.now(), size: Number(item.metadata?.size) || 0 });
      }
      if (data.length < PAGE) break;
    }

  const used = new Set<string>();
  for (let i = 0; i < files.length; i += 50) for (const p of await pathsInUse(files.slice(i, i + 50).map((f) => f.path))) used.add(p);
  const loose = files.filter((f) => !used.has(f.path));
  const ours = loose.filter((f) => OURS.test(f.path));
  const orphans = ours.filter((f) => f.at < Date.now() - days * 86_400_000);
  let deleted = 0;
  if (remove)
    for (const { path } of orphans) {
      if ((await pathsInUse([path])).has(path)) continue;
      const { error } = await bucket.remove([path]);
      if (error) throw new StoreError(JOURNAL_BUCKET);
      deleted++;
    }
  const sum = (list: typeof files) => list.reduce((n, f) => n + f.size, 0);
  return {
    files: files.length, bytes: sum(files), inUse: files.length - loose.length, tooNew: ours.length - orphans.length,
    unknown: loose.filter((f) => !OURS.test(f.path)).map((f) => f.path), orphans: orphans.map((f) => f.path), orphanBytes: sum(orphans), deleted,
  };
}
