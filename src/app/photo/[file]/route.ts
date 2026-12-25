// A JPEG of a stored photo (lib/journal/photo-jpeg.ts). Public photos open for
// everyone; a draft only with the signature on the shop's own LINE card.

import { memoryPhoto, readPhoto } from "@/lib/journal/blobs";
import { PHOTO_ID, signatureOk, smallJpeg } from "@/lib/journal/photo-jpeg";
import { getDraftByPhoto } from "@/lib/journal/store";
import { getVehicleByPhoto } from "@/lib/vehicles/store";

export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const [, id = ""] = /^(.+)\.jpg$/.exec((await params).file) ?? [];
  const missing = () => new Response(null, { status: 404 });
  if (!PHOTO_ID.test(id)) return missing();
  const post = (await getVehicleByPhoto(id)) ?? (await getDraftByPhoto(id));
  const open = post?.status === "published" || post?.status === "sold";
  if (!post || (!open && !signatureOk(id, new URL(request.url).searchParams.get("k")))) return missing();
  const data = memoryPhoto(id)?.data ?? (await readPhoto(id, post.photos.find((p) => p.id === id)!.storagePath));
  if (!data) return missing();
  return new Response(new Uint8Array(await smallJpeg(data)), {
    headers: { "content-type": "image/jpeg", "cache-control": open ? "public, max-age=3600" : "private, max-age=300", "x-robots-tag": "noindex", "x-content-type-options": "nosniff" },
  });
}
