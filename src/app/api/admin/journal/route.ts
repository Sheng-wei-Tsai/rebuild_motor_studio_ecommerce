import { acceptsDemo } from "@/lib/demo-request";
import { checkAdmin, loginAccepted, sessionCookie, writeAllowed } from "@/lib/journal/admin-auth";
import { decodeBase64Photo, ingestBatch, type IncomingPhoto } from "@/lib/journal/pipeline";
import {
  cancelDraft,
  getStorageMode,
  listDraftsForAdmin,
  getDraft,
  regenerateDraftCopy,
  removePhotoFromDraft,
  setCoverPhoto,
  updateDraftForAdmin,
} from "@/lib/journal/store";
import { JournalError } from "@/lib/journal/types";
import { photoDigest } from "@/lib/journal/blobs";
import { instagramReady } from "@/lib/instagram/account";
import { getJob } from "@/lib/instagram/queue";
import { postToInstagram, publishJournal } from "@/lib/post/publish";

export const maxDuration = 60;

const headers = { "cache-control": "private, no-store" };
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...headers, ...extra } });

function denied(status: 401 | 503, mode: string) {
  return json(
    {
      error: status === 503 ? "JOURNAL_ADMIN_TOKEN is not configured" : "unauthorized",
      mode,
    },
    status,
  );
}

function failure(error: unknown) {
  if (error instanceof JournalError) {
    const status = error.code === "not_found" ? 404 : 409;
    return json({ error: error.message, code: error.code }, status);
  }
  throw error;
}

export async function GET(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return denied(auth.status, auth.mode);
  const drafts = await listDraftsForAdmin();
  const jobs = await Promise.all(drafts.filter((d) => d.igStatus === "failed" || d.igStatus === "pending").map((d) => getJob("journal", d.id).catch(() => null)));
  return json({
    mode: auth.mode, storage: getStorageMode(), instagram: instagramReady(),
    drafts: drafts.map((d) => ({ ...d, seen: photoDigest(d.photos) })),
    igErrors: Object.fromEntries(jobs.flatMap((j) => (j?.last_error ? [[j.ref_id, j.last_error]] : []))),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return json({ error: "bad request" }, 400);

  if (body.action === "login" || body.action === "logout") {
    const auth = checkAdmin(request);
    if (auth.mode === "unavailable") return denied(503, auth.mode);
    if (!acceptsDemo(request)) return json({ error: "forbidden" }, 403);
    if (body.action === "logout") return json({ ok: true }, 200, { "set-cookie": sessionCookie(auth.mode, true) });
    if (!loginAccepted(body)) return denied(401, auth.mode);
    return json({ ok: true, mode: auth.mode }, 200, { "set-cookie": sessionCookie(auth.mode) });
  }

  const auth = checkAdmin(request);
  if (!auth.ok) return denied(auth.status, auth.mode);
  if (!writeAllowed(request, auth)) return json({ error: "forbidden" }, 403);
  const id = typeof body.id === "string" ? body.id : "";
  try {
    switch (body.action) {
      case "publish":
        return json({ draft: await publishJournal(id, { instagram: body.scheduleInstagram === true, seen: typeof body.seen === "string" ? body.seen : undefined }) });
      case "instagram": {
        await publishJournal(id, { instagram: true });
        return json({ message: await postToInstagram("journal", id, { budgetMs: 40_000 }), draft: await getDraft(id) });
      }
      case "cover":
        return json({ draft: await setCoverPhoto(id, String(body.photoId ?? "")) });
      case "cancel":
        return json({ draft: await cancelDraft(id) });
      case "regenerate":
        return json({ draft: await regenerateDraftCopy(id) });
      case "remove_photo":
        return json({ draft: await removePhotoFromDraft(id, String(body.photoId ?? "")) });
      case "upload": {
        const list = Array.isArray(body.photos) ? (body.photos as Record<string, unknown>[]) : [];
        const photos: IncomingPhoto[] = [];
        for (const p of list.slice(0, 20)) {
          const data = decodeBase64Photo(p?.dataBase64);
          if (data) photos.push({ data, mimeType: String(p.mimeType ?? ""), filename: String(p.filename ?? "") });
        }
        const note = typeof body.note === "string" ? body.note : undefined;
        if (photos.length === 0) return json({ error: "請選擇至少一張照片。" }, 400);
        const result = await ingestBatch({
          source: "admin",
          ownerRef: "admin:console",
          photos,
          note,
          bikeModel: typeof body.bikeModel === "string" ? body.bikeModel : undefined,
        });
        if (result.accepted === 0)
          return json({ error: result.rejected[0]?.reason ?? "沒有可接受的照片。", rejected: result.rejected }, 422);
        return json({ draft: result.draft, rejected: result.rejected });
      }
      default:
        return json({ error: "unknown action" }, 400);
    }
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return denied(auth.status, auth.mode);
  if (!writeAllowed(request, auth)) return json({ error: "forbidden" }, 403);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.id !== "string") return json({ error: "bad request" }, 400);
  try {
    return json({
      draft: await updateDraftForAdmin(body.id, {
        title: body.title as string | undefined,
        summary: body.summary as string | undefined,
        bodyMarkdown: body.bodyMarkdown as string | undefined,
        igCaption: body.igCaption as string | undefined,
        igHashtags: body.igHashtags as string[] | undefined,
        bikeModel: body.bikeModel as string | undefined,
        plateChecked: body.plateChecked as boolean | undefined,
        genuineParts: body.genuineParts,
        manualRef: body.manualRef,
      }),
    });
  } catch (error) {
    return failure(error);
  }
}
