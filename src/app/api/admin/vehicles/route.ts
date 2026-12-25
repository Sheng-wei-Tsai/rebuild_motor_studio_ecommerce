import { getJob } from "@/lib/instagram/queue";
import { instagramReady } from "@/lib/instagram/account";
import { photoDigest } from "@/lib/journal/blobs";
import { adminJson, forAdmin } from "@/lib/journal/admin-http";
import { decodeBase64Photo } from "@/lib/journal/pipeline";
import { getStorageMode } from "@/lib/journal/store";
import { JournalError } from "@/lib/journal/types";
import { postToInstagram, publishBike } from "@/lib/post/publish";
import {
  addPhotoToVehicle, cancelVehicle, cleanFacts, createVehicle, getVehicle, listVehicles, removeVehiclePhoto, setVehicleCover, setVehicleStatus, updateVehicle,
} from "@/lib/vehicles/store";

export const maxDuration = 60;

export async function GET(request: Request) {
  return forAdmin(request, async ({ mode }) => {
    const vehicles = await listVehicles(["draft", "published", "sold", "unlisted"]);
    const jobs = await Promise.all(vehicles.filter((v) => v.igStatus === "failed" || v.igStatus === "pending").map((v) => getJob("vehicle", v.id)));
    return { mode, storage: getStorageMode(), instagram: instagramReady(), vehicles: vehicles.map((v) => ({ ...v, seen: photoDigest(v.photos) })), igErrors: Object.fromEntries(jobs.flatMap((j) => (j?.last_error ? [[j.ref_id, j.last_error]] : []))) };
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return forAdmin(request, async () => {
    if (!body || typeof body.action !== "string") return adminJson({ error: "bad request" }, 400);
    const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");
    const id = text("id");
    switch (body.action) {
      case "create":
        return { vehicle: await createVehicle({ kind: body.kind === "new" ? "new" : "used", source: "admin", ownerRef: "admin:console", text: text("text") }) };
      case "photo": {
        const data = decodeBase64Photo(body.dataBase64);
        if (!data) throw new JournalError("invalid_input", "照片讀不到，或超過 10 MB。");
        return { vehicle: (await addPhotoToVehicle(id, { data, mimeType: text("mimeType") })).vehicle };
      }
      case "remove_photo":
        return { vehicle: await removeVehiclePhoto(id, text("photoId")) };
      case "cover":
        return { vehicle: await setVehicleCover(id, text("photoId")) };
      case "publish":
        return { vehicle: await publishBike(id, { confirmPrivacy: body.checked === true, seen: text("seen"), instagram: body.instagram === true }) };
      case "instagram": {
        await publishBike(id, { instagram: true });
        return { message: await postToInstagram("vehicle", id, { budgetMs: 40_000 }), vehicle: await getVehicle(id) };
      }
      case "sold":
      case "unlisted":
      case "published":
        return { vehicle: await setVehicleStatus(id, body.action) };
      case "cancel":
        return { vehicle: await cancelVehicle(id) };
    }
    throw new JournalError("invalid_input", "未知的操作。");
  });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown; facts?: Record<string, unknown> } | null;
  return forAdmin(request, async () => {
    if (!body || typeof body.id !== "string") return adminJson({ error: "bad request" }, 400);
    return { vehicle: await updateVehicle(body.id, cleanFacts(body.facts ?? {})) };
  });
}
