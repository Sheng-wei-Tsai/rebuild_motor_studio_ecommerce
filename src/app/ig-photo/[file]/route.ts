// The JPEG Instagram downloads when a post is made (lib/instagram/image.ts).
// It sits outside /api because robots.txt closes that, and answers only for
// photos that are already public on the site.

import { frameRatio, instagramJpeg } from "@/lib/instagram/image";
import { readPhoto } from "@/lib/journal/blobs";
import { getDraftByPhoto } from "@/lib/journal/store";
import { getVehicleByPhoto } from "@/lib/vehicles/store";

export const maxDuration = 60;

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = /^(jp_[0-9a-f]{32})\.jpg$/.exec((await params).file)?.[1];
  const missing = () => new Response(null, { status: 404 });
  if (!id) return missing();
  const post = (await getVehicleByPhoto(id)) ?? (await getDraftByPhoto(id));
  if (!post || post.status !== "published" || !post.plateChecked) return missing();
  const photo = post.photos.find((p) => p.id === id);
  const data = photo && (await readPhoto(id, photo.storagePath));
  if (!data) return missing();
  return new Response(new Uint8Array(await instagramJpeg(data, frameRatio(post.photos[0]))), {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex", "x-content-type-options": "nosniff" },
  });
}
