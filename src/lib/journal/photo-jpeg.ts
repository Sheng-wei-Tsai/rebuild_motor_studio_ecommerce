// A JPEG of a stored photo, for places that may not open WebP: LINE cards (JPEG
// or PNG, at most 1024 px) and the picture shown when a page is shared.
// Instagram has its own version in lib/instagram/image.ts.

import { createHmac, timingSafeEqual } from "node:crypto";

const SIDE = 1024;
type Photo = { id: string; publicUrl: string; width: number | null; height: number | null };

export const PHOTO_ID = /^jp_[0-9a-f]{32}$/;

export async function smallJpeg(data: Buffer): Promise<Buffer> {
  // Loaded here because every page that knows the site's address reads this file through lib/line/client.
  const { default: sharp } = await import("sharp");
  return sharp(data, { limitInputPixels: 60_000_000 })
    .rotate()
    .resize({ width: SIDE, height: SIDE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#17181a" })
    .jpeg({ quality: 82 })
    .toBuffer();
}

const sign = (id: string, key: string) => createHmac("sha256", key).update(`line-photo:${id}`).digest("base64url").slice(0, 22);

/** The address on a LINE card. It also opens a draft, so only the shop's own cards carry it. */
export function signedJpeg(photo: { id: string; publicUrl: string }): string {
  const key = process.env.LINE_CHANNEL_SECRET;
  return key && PHOTO_ID.test(photo.id) ? `/photo/${photo.id}.jpg?k=${sign(photo.id, key)}` : photo.publicUrl;
}

export function signatureOk(id: string, given: string | null): boolean {
  const key = process.env.LINE_CHANNEL_SECRET;
  if (!key || !given) return false;
  const [a, b] = [Buffer.from(given), Buffer.from(sign(id, key))];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The picture for a shared link. It opens once the photo is public. */
export function shareImage({ id, publicUrl, width, height }: Photo): { url: string; width?: number; height?: number } {
  const own = PHOTO_ID.test(id);
  const scale = own ? Math.min(1, SIDE / Math.max(width ?? 0, height ?? 0, 1)) : 1;
  return {
    url: own ? `/photo/${id}.jpg` : publicUrl,
    ...(width && height ? { width: Math.round(width * scale), height: Math.round(height * scale) } : {}),
  };
}
