import { checkAdmin } from "@/lib/journal/admin-auth";
import { readStoredPhoto } from "@/lib/journal/store";

// Serves EXIF-stripped photos held by the process-local store (no Supabase).
// Published photos are public; unpublished ones need the owner session.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^jp_[0-9a-f]{32}$/.test(id)) return new Response(null, { status: 404 });
  const admin = checkAdmin(request).ok;
  const blob = await readStoredPhoto(id, { allowUnpublished: admin });
  if (!blob) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(blob.data), {
    headers: {
      "content-type": blob.mimeType,
      "cache-control": admin ? "private, no-store" : "public, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}
