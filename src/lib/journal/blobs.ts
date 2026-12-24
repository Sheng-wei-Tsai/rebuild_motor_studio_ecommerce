// Photo files. Supabase Storage in production; process memory otherwise, served
// by /api/journal/photos/[id]. Journal and vehicle photos share both, so a photo
// can move between them without being copied.

import { createHash } from "node:crypto";
import { database, StoreError } from "@/lib/store/table";

export const JOURNAL_BUCKET = "journal-photos";

const g = globalThis as typeof globalThis & { __hfdPhotoBlobs?: Map<string, { data: Buffer; mimeType: string }> };
const blobs = () => (g.__hfdPhotoBlobs ??= new Map());

export function resetMemoryBlobs() {
  g.__hfdPhotoBlobs = undefined;
}

/** Stores the file and returns its public address. The path is random, never guessable. */
export async function putPhoto(id: string, path: string, data: Buffer, mimeType: string): Promise<string> {
  const db = database();
  if (!db) {
    blobs().set(id, { data, mimeType });
    return `/api/journal/photos/${id}`;
  }
  const bucket = db.storage.from(JOURNAL_BUCKET);
  const { error } = await bucket.upload(path, data, { contentType: mimeType, upsert: false, cacheControl: "31536000" });
  if (error) throw new StoreError(JOURNAL_BUCKET);
  return bucket.getPublicUrl(path).data.publicUrl;
}

export async function dropPhoto(id: string, path: string): Promise<void> {
  const db = database();
  if (db) await db.storage.from(JOURNAL_BUCKET).remove([path]);
  else blobs().delete(id);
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
