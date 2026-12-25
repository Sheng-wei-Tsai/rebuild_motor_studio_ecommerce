// Photo files. Supabase Storage in production; process memory otherwise, served
// by /api/journal/photos/[id]. Journal and vehicle photos share both, so a photo
// can move between them without being copied, and the same picture in two places
// is one file. A file goes when the last row that names it has gone:
//   whoever adds writes its row first, then looks whether the row it copied from
//   is still there; whoever removes deletes its row first, then looks for others.
// One of the two always notices, so no file is lost and no lock is needed.

import { createHash } from "node:crypto";
import { database, StoreError } from "@/lib/store/table";

export const JOURNAL_BUCKET = "journal-photos";

const g = globalThis as typeof globalThis & { __hfdPhotoBlobs?: Map<string, { data: Buffer; mimeType: string }> };
const blobs = () => (g.__hfdPhotoBlobs ??= new Map());

export function resetMemoryBlobs() {
  g.__hfdPhotoBlobs = undefined;
}

/** Rows that name a file, in both tables. */
const PHOTO_TABLES = ["journal_photos", "vehicle_photos"] as const;
type PhotoTable = (typeof PHOTO_TABLES)[number];
type Kept = { storagePath: string; publicUrl: string; mimeType: string; width: number | null; height: number | null };
type Twin = { table: PhotoTable; id: string; path: string };

/** Which of these files a photo still uses. Throws when the database cannot say. */
export async function pathsInUse(paths: string[]): Promise<Set<string>> {
  const used = new Set<string>();
  const db = database();
  if (!db) return used;
  for (const table of PHOTO_TABLES) {
    const { data, error } = await db.from(table).select("*").in("storage_path", paths).limit(1000).abortSignal(AbortSignal.timeout(6000));
    if (error || !Array.isArray(data)) throw new StoreError(table, error?.code);
    for (const row of data) used.add(row.storage_path);
  }
  return used;
}

async function sameFile(sha256: string): Promise<{ kept: Kept; twin: Twin } | null> {
  const db = database();
  if (!db) return null;
  for (const table of PHOTO_TABLES) {
    const { data } = await db.from(table).select("*").eq("sha256", sha256).limit(1).abortSignal(AbortSignal.timeout(6000));
    const row = data?.[0];
    if (row) return { kept: { storagePath: row.storage_path, publicUrl: row.public_url, mimeType: row.mime_type, width: row.width, height: row.height }, twin: { table, id: row.id, path: row.storage_path } };
  }
  return null;
}

/**
 * Stores a prepared photo, or names the file that already holds this picture.
 * Call `settle` once the photo's own row is written.
 */
export async function keepPhoto(table: PhotoTable, id: string, folder: string, photo: { buffer: Buffer; sha256: string } & Omit<Kept, "storagePath" | "publicUrl">) {
  const { mimeType, width, height } = photo;
  const store = async (): Promise<Kept> => {
    const storagePath = `${folder}/${id}.${mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg"}`;
    return { storagePath, publicUrl: await putPhoto(id, storagePath, photo.buffer, mimeType), mimeType, width, height };
  };
  const same = await sameFile(photo.sha256);
  const settle = async () => {
    const db = database();
    if (!same || !db) return;
    const { data } = await db.from(same.twin.table).select("*").eq("id", same.twin.id).eq("storage_path", same.twin.path).limit(1);
    if (data?.length) return;
    // The other one was removed meanwhile, and the file perhaps with it.
    const own = await store();
    const { error } = await db.from(table).update({ storage_path: own.storagePath, public_url: own.publicUrl, mime_type: mimeType, width, height }).eq("id", id);
    if (error) throw new StoreError(table, error.code);
  };
  return { kept: same?.kept ?? (await store()), settle };
}

/** Stores the file and returns its public address. The path is random, never guessable. */
export async function putPhoto(id: string, path: string, data: Buffer, mimeType: string): Promise<string> {
  const db = database();
  if (!db) {
    blobs().set(id, { data, mimeType });
    return `/api/journal/photos/${id}`;
  }
  const bucket = db.storage.from(JOURNAL_BUCKET);
  // A week, not a year: a photo taken down must also leave the caches that made smaller sizes of it.
  const { error } = await bucket.upload(path, data, { contentType: mimeType, upsert: false, cacheControl: "604800" });
  if (error) throw new StoreError(JOURNAL_BUCKET);
  return bucket.getPublicUrl(path).data.publicUrl;
}

/** Deletes the file, unless another photo uses it. Remove this photo's own row first. */
export async function dropPhoto(id: string, path: string): Promise<void> {
  const db = database();
  if (!db) return void blobs().delete(id);
  try {
    if ((await pathsInUse([path])).has(path)) return;
    const { error } = await db.storage.from(JOURNAL_BUCKET).remove([path]);
    if (error) throw error;
  } catch {
    // Better a file too many than one too few. scripts/photo-cleanup.ts finds it later.
    console.error("photo file left in storage");
  }
}

export function memoryPhoto(id: string) {
  return blobs().get(id) ?? null;
}

/** The bytes, for making the Instagram version. */
export async function readPhoto(id: string, path: string): Promise<Buffer | null> {
  const db = database();
  if (!db) return blobs().get(id)?.data ?? null;
  const { data, error } = await db.storage.from(JOURNAL_BUCKET).download(path);
  return error || !data ? null : Buffer.from(await data.arrayBuffer());
}

/**
 * Fingerprint of the photos on a preview card. Publishing sends it back, so a
 * photo that arrived after the owner looked can never go out unseen.
 */
export function photoDigest(photos: { id: string }[]): string {
  return createHash("sha256").update(photos.map((p) => p.id).sort().join(",")).digest("hex").slice(0, 12);
}
