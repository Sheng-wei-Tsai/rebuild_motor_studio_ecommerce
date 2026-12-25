// POST /api/journal/shortcut-upload — iPhone Shortcuts album upload.
// Same EXIF-strip + draft + copywriter pipeline as LINE.

import { deskUrl } from "@/lib/admin/config";
import { normalizeImageType } from "@/lib/journal/exif";
import {
  bearerMatches,
  decodeBase64Photo,
  ingestBatch,
  ingestVehicle,
  notifyOwnersOfDraft,
  notifyOwnersOfVehicle,
  type IncomingPhoto,
} from "@/lib/journal/pipeline";
import { JournalError } from "@/lib/journal/types";
import type { LineTransport } from "@/lib/line/client";

export const SHORTCUT_OWNER_REF = "shortcut:owner";
const MAX_BODY_BYTES = 60 * 1024 * 1024;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

type Parsed = { photos: IncomingPhoto[]; note?: string; bikeModel?: string; batchDate?: string; invalid: string[] };

async function parseMultipart(request: Request): Promise<Parsed> {
  const form = await request.formData();
  const photos: IncomingPhoto[] = [];
  const invalid: string[] = [];
  for (const key of ["photos", "photo", "photos[]", "file", "files"]) {
    for (const value of form.getAll(key)) {
      if (typeof value === "string") continue;
      const data = Buffer.from(await value.arrayBuffer());
      const mimeType = normalizeImageType(value.type || "") ?? (value.type || guessType(value.name));
      photos.push({ filename: value.name, mimeType, data });
    }
  }
  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  return {
    photos,
    note: str("note"),
    bikeModel: str("bike_model") ?? str("bikeModel"),
    batchDate: str("batch_date") ?? str("batchDate"),
    invalid,
  };
}

function guessType(name: string | undefined) {
  const ext = (name ?? "").split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "heic" || ext === "heif") return "image/heic";
  return "application/octet-stream";
}

async function parseJson(request: Request): Promise<Parsed> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | unknown[] | null;
  if (!body || typeof body !== "object") throw new JournalError("invalid_input", "JSON 格式錯誤。");
  const list = Array.isArray(body) ? body : Array.isArray(body.photos) ? body.photos : [];
  const meta = Array.isArray(body) ? {} : body;
  const photos: IncomingPhoto[] = [];
  const invalid: string[] = [];
  for (const item of list as Record<string, unknown>[]) {
    const data = decodeBase64Photo(item?.dataBase64);
    const filename = typeof item?.filename === "string" ? item.filename.slice(0, 120) : undefined;
    if (!data) {
      invalid.push(filename ?? "photo");
      continue;
    }
    const mimeType = typeof item.mimeType === "string" ? item.mimeType : guessType(filename);
    photos.push({ filename, mimeType, data });
  }
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  return {
    photos,
    note: str(meta.note),
    bikeModel: str(meta.bikeModel ?? meta.bike_model),
    batchDate: str(meta.batchDate ?? meta.batch_date),
    invalid,
  };
}

export async function handleShortcutUpload(
  request: Request,
  deps: { transport?: LineTransport } = {},
): Promise<Response> {
  const secret = process.env.JOURNAL_SHORTCUT_TOKEN;
  if (!secret) return json({ ok: false, error: "JOURNAL_SHORTCUT_TOKEN is not configured" }, 503);
  if (!bearerMatches(request.headers.get("authorization"), secret))
    return json({ ok: false, error: "unauthorized" }, 401);
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) return json({ ok: false, error: "payload too large" }, 413);

  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  let parsed: Parsed;
  try {
    if (type === "multipart/form-data") parsed = await parseMultipart(request);
    else if (type === "application/json") parsed = await parseJson(request);
    else return json({ ok: false, error: "use multipart/form-data or application/json" }, 415);
  } catch (error) {
    const message = error instanceof JournalError ? error.message : "無法讀取上傳內容。";
    return json({ ok: false, error: message }, 400);
  }
  if (parsed.photos.length === 0 && !parsed.note)
    return json({ ok: false, error: "請至少附一張照片（photos）或一段說明（note）。", invalid: parsed.invalid }, 400);

  const unreadable = parsed.invalid.map((filename) => ({ filename, reason: "base64 無法解析或超過 10 MB" }));
  try {
    const listing = await ingestVehicle({ source: "shortcut", ownerRef: SHORTCUT_OWNER_REF, photos: parsed.photos, note: parsed.note });
    if (listing) {
      const { vehicle, rejected } = listing;
      return json({
        ok: true,
        vehicleId: vehicle.id,
        photoCount: vehicle.photos.length,
        status: vehicle.status,
        title: vehicle.name,
        previewUrl: `${deskUrl()}/admin/vehicles?id=${vehicle.id}`,
        lineNotified: await notifyOwnersOfVehicle(vehicle, deps.transport),
        rejected: [...rejected, ...unreadable],
      });
    }
    const result = await ingestBatch({
      source: "shortcut",
      ownerRef: SHORTCUT_OWNER_REF,
      photos: parsed.photos,
      note: parsed.note,
      bikeModel: parsed.bikeModel,
      batchDate: parsed.batchDate,
    });
    if (parsed.photos.length > 0 && result.accepted === 0)
      return json({ ok: false, error: "沒有可接受的照片。", rejected: result.rejected }, 422);
    const lineNotified =
      result.draft.status === "preview_ready" ? await notifyOwnersOfDraft(result.draft, deps.transport) : false;
    return json({
      ok: true,
      draftId: result.draft.id,
      photoCount: result.draft.photos.length,
      status: result.draft.status,
      title: result.draft.title,
      previewUrl: `${deskUrl()}/admin/journal?draft=${encodeURIComponent(result.draft.id)}`,
      lineNotified,
      rejected: [...result.rejected, ...unreadable],
    });
  } catch (error) {
    if (error instanceof JournalError) return json({ ok: false, error: error.message }, 400);
    throw error;
  }
}
