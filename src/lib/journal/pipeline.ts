// Shared photo-to-journal pipeline used by the iPhone Shortcut endpoint and
// the admin quick upload. LINE uses the same store functions one image at a
// time (see src/lib/line/webhook.ts).

import { timingSafeEqual, createHash, randomUUID } from "node:crypto";
import { instagramReady } from "@/lib/instagram/account";
import { ImagePrivacyError, MAX_PHOTO_BYTES } from "@/lib/journal/exif";
import {
  addPhotoToDraft,
  appendNoteAndGeneratePreview,
  getOrCreateTodayDraft,
} from "@/lib/journal/store";
import { isIsoDate, JournalError, MAX_PHOTOS_PER_DRAFT, type JournalDraft, type JournalSource } from "@/lib/journal/types";
import { buildDraftPreviewFlex, notifyOwners, siteUrl, type LineTransport } from "@/lib/line/client";
import { buildVehiclePreview } from "@/lib/line/vehicle-messages";
import { vehicleKind } from "@/lib/vehicles/parse";
import { addPhotoToVehicle, createVehicle } from "@/lib/vehicles/store";
import type { Vehicle } from "@/lib/vehicles/types";

export type IncomingPhoto = { filename?: string; mimeType: string; data: Buffer };

export type IngestResult = {
  draft: JournalDraft;
  accepted: number;
  rejected: { filename?: string; reason: string }[];
};

export async function ingestBatch(input: {
  source: JournalSource;
  ownerRef: string;
  photos: IncomingPhoto[];
  note?: string;
  bikeModel?: string;
  batchDate?: string;
}): Promise<IngestResult> {
  if (input.batchDate !== undefined && !isIsoDate(input.batchDate))
    throw new JournalError("invalid_input", "batch_date 必須是 YYYY-MM-DD。");
  if (input.photos.length > MAX_PHOTOS_PER_DRAFT)
    throw new JournalError("too_many_photos", `一次最多 ${MAX_PHOTOS_PER_DRAFT} 張照片。`);
  let draft = await getOrCreateTodayDraft({
    source: input.source,
    ownerRef: input.ownerRef,
    batchDate: input.batchDate,
  });
  const rejected: IngestResult["rejected"] = [];
  let accepted = 0;
  const batch = { sentAt: Date.now(), setId: randomUUID() };
  for (const [setIndex, photo] of input.photos.entries()) {
    try {
      draft = (await addPhotoToDraft(draft.id, photo, { ...batch, setIndex })).draft;
      accepted++;
    } catch (error) {
      if (error instanceof ImagePrivacyError || error instanceof JournalError)
        rejected.push({ filename: photo.filename, reason: error.message });
      else throw error;
    }
  }
  if (accepted > 0 || input.note?.trim() || input.bikeModel?.trim())
    draft = await appendNoteAndGeneratePreview(draft.id, input.note, { bikeModel: input.bikeModel });
  return { draft, accepted, rejected };
}

/** 「二手車 …」 or 「新車 …」 with photos becomes a listing draft. null when the note is about a repair. */
export async function ingestVehicle(input: { source: JournalSource; ownerRef: string; photos: IncomingPhoto[]; note?: string }) {
  const kind = vehicleKind(input.note ?? "");
  if (!kind) return null;
  let vehicle = await createVehicle({ kind, source: input.source, ownerRef: input.ownerRef, text: input.note });
  const rejected: IngestResult["rejected"] = [];
  const batch = { sentAt: Date.now(), setId: randomUUID() };
  for (const [setIndex, photo] of input.photos.entries()) {
    try {
      vehicle = (await addPhotoToVehicle(vehicle.id, photo, { ...batch, setIndex })).vehicle;
    } catch (error) {
      if (!(error instanceof ImagePrivacyError || error instanceof JournalError)) throw error;
      rejected.push({ filename: photo.filename, reason: error.message });
    }
  }
  return { vehicle, rejected };
}

/** Pushes the preview card to every configured owner. Never throws. */
export async function notifyOwnersOfDraft(draft: JournalDraft, transport?: LineTransport): Promise<boolean> {
  return notifyOwners([buildDraftPreviewFlex(draft, siteUrl(), { instagram: instagramReady() })], transport);
}
export async function notifyOwnersOfVehicle(vehicle: Vehicle, transport?: LineTransport): Promise<boolean> {
  return notifyOwners([buildVehiclePreview(vehicle, { instagram: instagramReady() })], transport);
}

/** Constant-time bearer check. Hashing first equalises lengths. */
export function bearerMatches(header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return false;
  const a = createHash("sha256").update(match[1].trim()).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

export function decodeBase64Photo(value: unknown): Buffer | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/=_-]*$/.test(cleaned)) return null;
  if (cleaned.length > Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 8) return null;
  return Buffer.from(cleaned, "base64");
}
