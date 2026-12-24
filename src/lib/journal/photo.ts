// Everything a photo goes through before it is stored, whichever way it came in
// (LINE, phone page, Shortcut, shared folder, console) and whatever it shows
// (a repair or a bike for sale).

import { createHash } from "node:crypto";
import { ImagePrivacyError, MAX_PHOTO_BYTES, sniffImageType, stripExifMetadata, type StrippedImage } from "@/lib/journal/exif";

/** Where a photo came from. All optional: a console upload has none of it. */
export type Arrival = {
  /** Same key, same photo: a retried delivery is recognised by it. */
  sourceKey?: string;
  /** When the owner sent it (ms), not when it reached us. */
  sentAt?: number;
  /** Photos picked together, and the place in that pick. */
  setId?: string;
  setIndex?: number;
};

export type Ordered = {
  sortOrder: number;
  sentAt?: number | null;
  setId?: string | null;
  setIndex?: number | null;
  createdAt: string;
};

/**
 * The order the owner picked, not the order of arrival: LINE delivers a batch
 * "in an undefined order". A hand-set order (sortOrder) always wins.
 */
export function inOwnerOrder<P extends Ordered>(photos: P[]): P[] {
  const started = new Map<string, number>();
  const time = (p: P) => p.sentAt ?? Date.parse(p.createdAt);
  for (const p of photos) if (p.setId) started.set(p.setId, Math.min(started.get(p.setId) ?? Infinity, time(p)));
  const group = (p: P) => (p.setId ? started.get(p.setId)! : time(p));
  return [...photos].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      group(a) - group(b) ||
      (a.setId ?? "").localeCompare(b.setId ?? "") ||
      (a.setIndex ?? 0) - (b.setIndex ?? 0) ||
      time(a) - time(b) ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

/** Longest side kept for the website. Sharp on a phone or laptop, light enough for either. */
const MAX_SIDE = 2400;
const MAX_PIXELS = 60_000_000;

export function isHeic(data: Buffer): boolean {
  return data.length > 12 && data.toString("latin1", 4, 8) === "ftyp" && /^(heic|heix|heim|heis|hevc|hevx|mif1|msf1)$/.test(data.toString("latin1", 8, 12));
}

async function heicToJpeg(data: Buffer): Promise<Buffer> {
  try {
    const [{ default: decode }, { default: sharp }] = await Promise.all([import("heic-decode"), import("sharp")]);
    const { width, height, data: pixels } = await decode({ buffer: data });
    if (width * height > MAX_PIXELS) throw new Error("too many pixels");
    return await sharp(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength), { raw: { width, height, channels: 4 } })
      .removeAlpha()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer();
  } catch {
    throw new ImagePrivacyError("corrupt", "這張 iPhone 照片（HEIC）無法轉換，請改用「手機發文頁」或 LINE 傳。");
  }
}

export type PreparedPhoto = StrippedImage & { sha256: string };

/** HEIC becomes JPEG, metadata goes, oversized photos come down to a sensible size. */
export async function preparePhoto(input: { data: Buffer; mimeType: string }): Promise<PreparedPhoto> {
  let { data, mimeType } = input;
  if (isHeic(data)) {
    if (data.length > MAX_PHOTO_BYTES * 2) throw new ImagePrivacyError("too_large", "照片太大，請縮小後再傳。");
    data = await heicToJpeg(data);
    mimeType = "image/jpeg";
  }
  let clean = stripExifMetadata(data, mimeType);
  // Turned photos are redrawn upright, so the stored width and height are the real ones.
  const turned = clean.buffer.subarray(0, 64).includes("Exif\0\0");
  if (turned || Math.max(clean.width ?? 0, clean.height ?? 0) > MAX_SIDE) {
    const { default: sharp } = await import("sharp");
    const small = await sharp(clean.buffer, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer()
      .catch(() => null);
    // A photo sharp cannot read is still a clean one: keep it as it is.
    if (small) clean = { ...stripExifMetadata(small, "image/jpeg"), removedSegments: clean.removedSegments };
  }
  return { ...clean, sha256: createHash("sha256").update(clean.buffer).digest("hex") };
}

export { sniffImageType };
