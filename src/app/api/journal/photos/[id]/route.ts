import { memoryPhoto } from "@/lib/journal/blobs";
import { checkAdmin } from "@/lib/journal/admin-auth";
import { getDraftByPhoto } from "@/lib/journal/store";
import { readDevice } from "@/lib/post/devices";
import { getVehicleByPhoto } from "@/lib/vehicles/store";

// Serves EXIF-stripped photos held by the process-local store (no Supabase),
// for journal posts and bikes alike. Published photos are public; unpublished
// ones need the owner session or a signed-in shop phone.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const blob = /^jp_[0-9a-f]{32}$/.test(id) ? memoryPhoto(id) : null;
  if (!blob) return new Response(null, { status: 404 });
  const status = (await getDraftByPhoto(id))?.status ?? (await getVehicleByPhoto(id))?.status;
  const isPublic = status === "published" || status === "sold";
  if (!isPublic && !(await checkAdmin(request)).ok && !(await readDevice(request))) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(blob.data), {
    headers: {
      "content-type": blob.mimeType,
      "cache-control": isPublic ? "public, max-age=3600" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
