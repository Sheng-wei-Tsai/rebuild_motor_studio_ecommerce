// Everything a photo goes through before it is stored, whichever way it came in
// (LINE, phone page, Shortcut, shared folder, console) and whatever it shows
// (a repair or a bike for sale).

import { createHash } from "node:crypto";
import type { Sharp } from "sharp";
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

/**
 * One file per photo; Next makes the smaller sizes. WebP at 80 and 2048 px was
 * chosen by measuring the shop's own photos: a third fewer bytes than the JPEGs
 * they came as, with no difference to be seen on the page. AVIF is smaller still
 * but takes over twice as long and does not open on older phones.
 */
const MAX_SIDE = 2048;
const QUALITY = 80;
const MAX_PIXELS = 60_000_000;

export function isHeic(data: Buffer): boolean {
  return data.length > 12 && data.toString("latin1", 4, 8) === "ftyp" && /^(heic|heix|heim|heis|hevc|hevx|mif1|msf1)$/.test(data.toString("latin1", 8, 12));
}

/** Upright, in ordinary colours, without metadata. Null when nothing below `limit` bytes comes out. */
async function toWebp(open: () => Sharp, limit: number, qualities: number[]): Promise<StrippedImage | null> {
  for (const quality of qualities) {
    const small = await open()
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer();
    if (small.length < limit) return stripExifMetadata(small, "image/webp");
  }
  return null;
}

async function fromHeic(data: Buffer): Promise<StrippedImage> {
  try {
    const [{ default: decode }, { default: sharp }] = await Promise.all([import("heic-decode"), import("sharp")]);
    const { width, height, data: pixels } = await decode({ buffer: data });
    if (width * height > MAX_PIXELS) throw new Error("too many pixels");
    const raw = Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength);
    const open = () => sharp(raw, { raw: { width, height, channels: 4 } }).removeAlpha();
    // A website cannot show the HEIC itself, so the last try counts whatever its size.
    return (await toWebp(open, data.length, [QUALITY, 65])) ?? (await toWebp(open, Infinity, [50]))!;
  } catch {
    throw new ImagePrivacyError("corrupt", "這張 iPhone 照片（HEIC）無法轉換，請改用「手機發文頁」或 LINE 傳。");
  }
}

/** `sha256` is that of the picture as it arrived, without metadata, so it does not change with the encoder. */
export type PreparedPhoto = StrippedImage & { sha256: string };

const hash = (data: Buffer) => createHash("sha256").update(data).digest("hex");

/** Metadata goes, the photo is stood upright, and the smallest good version is kept. Never larger than what came in. */
export async function preparePhoto(input: { data: Buffer; mimeType: string }): Promise<PreparedPhoto> {
  const { data, mimeType } = input;
  if (isHeic(data)) {
    if (data.length > MAX_PHOTO_BYTES * 2) throw new ImagePrivacyError("too_large", "照片太大，請縮小後再傳。");
    return { ...(await fromHeic(data)), sha256: hash(data) };
  }
  const clean = stripExifMetadata(data, mimeType);
  const sha256 = hash(clean.buffer);
  const { default: sharp } = await import("sharp");
  // The original goes in, because its colour profile is still there; none of its metadata comes out.
  const open = () => sharp(data, { limitInputPixels: MAX_PIXELS });
  try {
    const { orientation = 1 } = await sharp(clean.buffer).metadata();
    const fits = orientation === 1 && Math.max(clean.width ?? 0, clean.height ?? 0) <= MAX_SIDE;
    // Saving next to nothing is not worth compressing a second time.
    const small = fits ? await toWebp(open, clean.buffer.length * 0.9, [QUALITY]) : await toWebp(open, clean.buffer.length, [QUALITY, 65, 50]);
    if (small) return { ...small, removedSegments: clean.removedSegments, sha256 };
    if (orientation >= 5) return { ...clean, width: clean.height, height: clean.width, sha256 };
  } catch {
    // A photo sharp cannot read is still a clean one: keep it as it is.
  }
  return { ...clean, sha256 };
}

export { sniffImageType };
