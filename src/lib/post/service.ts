// What the phone page can do. One shape for a repair and for a bike, so the
// page has one list, one preview and one publish button.

import { createHash } from "node:crypto";
import { driveConfig } from "@/lib/import/drive";
import { instagramReady } from "@/lib/instagram/account";
import { photoDigest } from "@/lib/journal/blobs";
import {
  addPhotoToDraft, cancelDraft, getDraft, getOrCreateTodayDraft, listDraftsForAdmin, removePhotoFromDraft, rewriteDraft, setCoverPhoto,
} from "@/lib/journal/store";
import { isIsoDate, JournalError, sourceLabel, taipeiDate, type GenuinePart, type JournalDraft, type ManualRef } from "@/lib/journal/types";
import { publishBike, publishJournal } from "@/lib/post/publish";
import {
  addPhotoToVehicle, cancelVehicle, cleanFacts, createVehicle, describeVehicle, getVehicle, listVehicles, removeVehiclePhoto, setVehicleCover,
  setVehicleStatus, updateVehicle,
} from "@/lib/vehicles/store";
import { vehiclePath, type Vehicle, type VehicleFacts, type VehicleKind } from "@/lib/vehicles/types";

export type PostType = "journal" | VehicleKind;
export type PostItem = {
  type: PostType;
  id: string;
  state: "draft" | "live" | "sold" | "unlisted" | "cancelled";
  from: string;
  title: string;
  photos: { id: string; src: string; width: number | null; height: number | null }[];
  /** Fingerprint of exactly these photos. Publishing sends it back. */
  seen: string;
  path: string | null;
  instagram: { status: string; link: string | null };
  journal?: { note: string; bikeModel: string; summary: string; body: string; caption: string; parts: GenuinePart[]; manual: ManualRef | null };
  bike?: VehicleFacts & { unresolved: string[] };
};

const photosOf = (list: { id: string; publicUrl: string; width: number | null; height: number | null }[]) =>
  list.map((p) => ({ id: p.id, src: p.publicUrl, width: p.width, height: p.height }));

const journalItem = (d: JournalDraft): PostItem => ({
  type: "journal", id: d.id, from: sourceLabel(d.source), title: d.title,
  state: d.status === "published" ? "live" : d.status === "cancelled" ? "cancelled" : "draft",
  photos: photosOf(d.photos), seen: photoDigest(d.photos),
  path: d.status === "published" ? `/journal/${d.slug}` : null,
  instagram: { status: d.igStatus, link: d.igPermalink },
  journal: { note: d.rawNotes, bikeModel: d.bikeModel, summary: d.summary, body: d.bodyMarkdown, caption: d.igCaption, parts: d.genuineParts, manual: d.manualRef },
});
const bikeItem = (v: Vehicle): PostItem => ({
  type: v.kind, id: v.id, from: sourceLabel(v.source), title: v.name,
  state: v.status === "published" ? "live" : v.status,
  photos: photosOf(v.photos), seen: photoDigest(v.photos),
  path: v.status === "published" || v.status === "sold" ? vehiclePath(v) : null,
  instagram: { status: v.igStatus, link: v.igPermalink },
  bike: {
    name: v.name, brand: v.brand, year: v.year, displacementCc: v.displacementCc, mileageKm: v.mileageKm,
    priceTwd: v.priceTwd, color: v.color, note: v.note, unresolved: v.unresolved,
  },
});

export const isPostType = (v: unknown): v is PostType => v === "journal" || v === "used" || v === "new";

/** Everything the first screen shows. */
export async function overview() {
  const [journal, bikes] = await Promise.all([listDraftsForAdmin(), listVehicles(["draft", "published", "sold", "unlisted"])]);
  const drafts = [
    ...journal.filter((d) => d.status !== "published" && (d.photos.length || d.rawNotes)).map((d) => ({ at: d.updatedAt, item: journalItem(d) })),
    ...bikes.filter((v) => v.status === "draft" && (v.photos.length || v.name)).map((v) => ({ at: v.updatedAt, item: bikeItem(v) })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20).map((x) => x.item);
  const rank = { published: 0, unlisted: 1, sold: 2, draft: 3, cancelled: 4 };
  const stock = bikes.filter((v) => v.status !== "draft").sort((a, b) => rank[a.status] - rank[b.status]).slice(0, 40).map(bikeItem);
  return { instagram: instagramReady(), album: driveConfig() !== null, drafts, stock };
}

export async function getItem(type: PostType, id: string): Promise<PostItem> {
  if (type === "journal") {
    const d = await getDraft(id);
    if (d) return journalItem(d);
  } else {
    const v = await getVehicle(id);
    if (v) return bikeItem(v);
  }
  throw new JournalError("not_found", "找不到這份草稿，可能已被取消。");
}

const BATCH = /^[0-9a-f-]{16,40}$/;

/** The draft a phone batch goes to. The same batch always means the same draft. */
async function openBatch(type: PostType, batch: string, day: string): Promise<string> {
  if (!BATCH.test(batch)) throw new JournalError("invalid_input", "無法辨識這批照片，請重新開始。");
  const ownerRef = `post:${batch}`;
  if (type === "journal") {
    const today = isIsoDate(day) && Math.abs(Date.parse(day) - Date.now()) < 8 * 86_400_000 ? day : taipeiDate();
    return (await getOrCreateTodayDraft({ source: "phone", ownerRef, batchDate: today, once: true })).id;
  }
  const id = `${type === "used" ? "u" : "n"}-${createHash("sha256").update(ownerRef).digest("hex").slice(0, 10)}`;
  return (await createVehicle({ kind: type, source: "phone", ownerRef, id })).id;
}

export async function receivePhoto(input: {
  type: PostType; id?: string; batch: string; day: string; photo: string; index: number; sentAt: number; data: Buffer; mimeType: string;
}): Promise<{ id: string; photoId: string }> {
  if (!BATCH.test(input.photo)) throw new JournalError("invalid_input", "無法辨識這張照片，請重新選擇。");
  const id = input.id ?? (await openBatch(input.type, input.batch, input.day));
  // A retried upload carries the same key, so the photo is stored once.
  const arrival = { sourceKey: `post:${input.photo}`, sentAt: input.sentAt, setId: input.batch, setIndex: input.index };
  const file = { data: input.data, mimeType: input.mimeType };
  const { photo } = input.type === "journal" ? await addPhotoToDraft(id, file, arrival) : await addPhotoToVehicle(id, file, arrival);
  return { id, photoId: photo.id };
}

export type PostForm = { text?: string; bikeModel?: string; parts?: unknown; manual?: unknown; facts?: Record<string, unknown> };

/** Reads the sentence and returns the preview. For a bike, `facts` are corrections typed into the fields. */
export async function writeItem(type: PostType, ref: { id?: string; batch?: string; day?: string }, form: PostForm): Promise<PostItem> {
  const id = ref.id ?? (await openBatch(type, ref.batch ?? "", ref.day ?? ""));
  if (type === "journal")
    return journalItem(await rewriteDraft(id, { note: form.text ?? "", bikeModel: form.bikeModel, genuineParts: form.parts, manualRef: form.manual }));
  let vehicle: Vehicle | null = null;
  if (form.text?.trim()) vehicle = await describeVehicle(id, form.text, type);
  if (form.facts) vehicle = await updateVehicle(id, cleanFacts(form.facts));
  return vehicle ? bikeItem(vehicle) : getItem(type, id);
}

export async function publishItem(type: PostType, id: string, options: { seen: string; instagram: boolean; confirmPrivacy: boolean }): Promise<PostItem> {
  if (!options.confirmPrivacy) throw new JournalError("privacy_unconfirmed", "請先確認照片沒有拍到車牌與人臉。");
  return type === "journal" ? journalItem(await publishJournal(id, options)) : bikeItem(await publishBike(id, options));
}

export async function changeItem(type: PostType, id: string, action: string, photoId: string): Promise<PostItem> {
  const journal = type === "journal";
  switch (action) {
    case "cancel":
      return journal ? journalItem(await cancelDraft(id)) : bikeItem(await cancelVehicle(id));
    case "remove_photo":
      return journal ? journalItem(await removePhotoFromDraft(id, photoId)) : bikeItem(await removeVehiclePhoto(id, photoId));
    case "cover":
      return journal ? journalItem(await setCoverPhoto(id, photoId)) : bikeItem(await setVehicleCover(id, photoId));
    case "sold":
    case "unlisted":
    case "published":
      if (!journal) return bikeItem(await setVehicleStatus(id, action));
  }
  throw new JournalError("invalid_input", "未知的操作。");
}
