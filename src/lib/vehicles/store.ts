// Bikes for sale, used and new. LINE, the phone page, shared folders and the
// console all use these functions; the public pages use the two read ones.

import { randomBytes, randomUUID } from "node:crypto";
import { newBikes } from "@/lib/data";
import { dropPhoto, keepPhoto, photoDigest } from "@/lib/journal/blobs";
import { inOwnerOrder, preparePhoto, type Arrival } from "@/lib/journal/photo";
import { redactSensitive } from "@/lib/journal/copywriter";
import { attachPhoto, movePhotosFromDraft } from "@/lib/journal/store";
import { JournalError, MAX_PHOTOS_PER_DRAFT, type JournalSource } from "@/lib/journal/types";
import { table } from "@/lib/store/table";
import { brandOf, parseCorrection, parseVehicle, PLATE, VALID } from "@/lib/vehicles/parse";
import type { PublicVehicle, Vehicle, VehicleFacts, VehicleKind, VehiclePhoto, VehicleStatus } from "@/lib/vehicles/types";

/** How long a sold bike stays in the list, marked as sold. Its own page stays. */
const SOLD_SHOWN_DAYS = 30;

type Row = {
  id: string; kind: VehicleKind; status: VehicleStatus; source: JournalSource; owner_ref: string;
  name: string; brand: string; year: number | null; displacement_cc: number | null; mileage_km: number | null;
  price_twd: number | null; color: string; note: string; unresolved: string[]; catalog_id: string | null;
  plate_checked: boolean; ig_status: Vehicle["igStatus"]; ig_permalink: string | null;
  published_at: string | null; sold_at: string | null; created_at: string; updated_at: string;
};
type PhotoRow = {
  id: string; vehicle_id: string; storage_path: string; public_url: string; mime_type: string;
  width: number | null; height: number | null; sort_order: number; exif_stripped: boolean;
  source_key: string | null; sent_at: number | null; set_id: string | null; set_index: number | null;
  sha256: string | null; created_at: string;
};

const vehicles = table<Row>("vehicles", [["id"]]);
const photos = table<PhotoRow>("vehicle_photos", [["id"], ["vehicle_id", "source_key"], ["vehicle_id", "sha256"]]);

const toPhoto = (r: PhotoRow): VehiclePhoto => ({
  id: r.id, vehicleId: r.vehicle_id, storagePath: r.storage_path, publicUrl: r.public_url, mimeType: r.mime_type,
  width: r.width, height: r.height, sortOrder: r.sort_order, exifStripped: r.exif_stripped, createdAt: r.created_at,
  sourceKey: r.source_key, sentAt: r.sent_at === null ? null : Number(r.sent_at), setId: r.set_id, setIndex: r.set_index, sha256: r.sha256,
});
const photoRow = (p: VehiclePhoto): PhotoRow => ({
  id: p.id, vehicle_id: p.vehicleId, storage_path: p.storagePath, public_url: p.publicUrl, mime_type: p.mimeType,
  width: p.width, height: p.height, sort_order: p.sortOrder, exif_stripped: p.exifStripped, created_at: p.createdAt,
  source_key: p.sourceKey ?? null, sent_at: p.sentAt ?? null, set_id: p.setId ?? null, set_index: p.setIndex ?? null, sha256: p.sha256 ?? null,
});
const toVehicle = (r: Row, own: PhotoRow[]): Vehicle => ({
  id: r.id, kind: r.kind, status: r.status, source: r.source, ownerRef: r.owner_ref, name: r.name, brand: r.brand,
  year: r.year, displacementCc: r.displacement_cc, mileageKm: r.mileage_km, priceTwd: r.price_twd, color: r.color, note: r.note,
  unresolved: r.unresolved ?? [], catalogId: r.catalog_id, plateChecked: r.plate_checked, igStatus: r.ig_status, igPermalink: r.ig_permalink,
  publishedAt: r.published_at, soldAt: r.sold_at, createdAt: r.created_at, updatedAt: r.updated_at,
  photos: inOwnerOrder(own.map(toPhoto)),
});
const factColumns = (f: Partial<VehicleFacts>): Partial<Row> => {
  const out: Partial<Row> = {};
  if (f.name !== undefined) out.name = f.name;
  if (f.brand !== undefined) out.brand = f.brand;
  if (f.year !== undefined) out.year = f.year;
  if (f.displacementCc !== undefined) out.displacement_cc = f.displacementCc;
  if (f.mileageKm !== undefined) out.mileage_km = f.mileageKm;
  if (f.priceTwd !== undefined) out.price_twd = f.priceTwd;
  if (f.color !== undefined) out.color = f.color;
  if (f.note !== undefined) out.note = f.note;
  return out;
};

const now = () => new Date().toISOString();
const NOT_FOUND = () => new JournalError("not_found", "找不到這台車，可能已被取消。");

/** Visitors are told to phone after two seconds rather than kept waiting. */
const PUBLIC_PATIENCE = 2000;

async function withPhotos(rows: Row[], patience?: number): Promise<Vehicle[]> {
  if (!rows.length) return [];
  const all = await photos.find({ vehicle_id: { in: rows.map((r) => r.id) } }, { limit: 2000, patience });
  return rows.map((r) => toVehicle(r, all.filter((p) => p.vehicle_id === r.id)));
}

export async function getVehicle(id: string, patience?: number): Promise<Vehicle | null> {
  if (!/^[a-z0-9-]{4,40}$/.test(id)) return null;
  return (await withPhotos(await vehicles.find({ id }, { patience }), patience))[0] ?? null;
}
async function need(id: string): Promise<Vehicle> {
  const v = await getVehicle(id);
  if (!v) throw NOT_FOUND();
  return v;
}
/** Conditional save: null when the listing was no longer in one of `from`. */
async function change(id: string, from: VehicleStatus[], patch: Partial<Row>): Promise<Vehicle | null> {
  const [row] = await vehicles.update({ id, status: { in: from } }, { ...patch, updated_at: now() });
  return row ? (await withPhotos([row]))[0] : null;
}

/**
 * The catalogue bike this name means, only when exactly one fits. Shop staff
 * write 「JET SL 158」 for 「JET SL+ 158 SUPERC」, so the makers' extra words are
 * ignored on a second look. Any other difference may be another model: no match.
 */
export function catalogMatch(name: string): string | null {
  const key = (s: string) => s.toUpperCase().replace(/三陽|光陽|山葉|SYM|KYMCO|YAMAHA/g, "").replace(/[^A-Z0-9\u4e00-\u9fff]/g, "");
  const plain = (s: string) => key(s.toUpperCase().replace(/全新|超跑|\b(NEW|SUPERC|PREMIUM|LED|ISG)\b/g, ""));
  for (const read of [key, plain]) {
    const wanted = read(name);
    if (wanted.length < 3) return null;
    const found = newBikes.filter((b) => read(b.model) === wanted || read(b.nameCn) === wanted);
    if (found.length) return found.length === 1 ? found[0].id : null;
  }
  return null;
}

export async function createVehicle(input: { kind: VehicleKind; source: JournalSource; ownerRef: string; text?: string; id?: string }): Promise<Vehicle> {
  const { unresolved, ...facts } = parseVehicle(input.text ?? "", input.kind);
  const at = now();
  const row: Row = {
    id: input.id ?? `${input.kind === "used" ? "u" : "n"}-${randomBytes(5).toString("hex")}`,
    kind: input.kind, status: "draft", source: input.source, owner_ref: input.ownerRef,
    name: "", brand: "", year: null, displacement_cc: null, mileage_km: null, price_twd: null, color: "", note: "",
    ...factColumns(facts), unresolved,
    catalog_id: input.kind === "new" ? catalogMatch(facts.name) : null,
    plate_checked: false, ig_status: "not_configured", ig_permalink: null, published_at: null, sold_at: null, created_at: at, updated_at: at,
  };
  // A fixed id (phone page, folder import) makes a repeated request land on the same draft.
  if (!(await vehicles.insert(row)) && !input.id) throw new JournalError("invalid_state", "請再試一次。");
  return need(row.id);
}

/** Replaces every fact with what this sentence says. */
export async function describeVehicle(id: string, text: string, kind?: VehicleKind): Promise<Vehicle> {
  const current = await need(id);
  const as = kind ?? current.kind;
  const { unresolved, ...facts } = parseVehicle(text, as);
  const saved = await change(id, ["draft"], { ...factColumns(facts), unresolved, kind: as, catalog_id: as === "new" ? catalogMatch(facts.name) : null });
  if (!saved) throw new JournalError("invalid_state", "這台車已上架或取消，請改用「價格 42000」這種方式修改。");
  return saved;
}

/** 「價格 42000」. null when the text is not a correction. */
export async function correctVehicle(id: string, text: string): Promise<{ vehicle: Vehicle; problems: string[] } | null> {
  const fix = parseCorrection(text);
  if (!fix) return null;
  return { vehicle: await updateVehicle(id, fix.patch), problems: fix.problems };
}

export async function updateVehicle(id: string, input: Partial<VehicleFacts>): Promise<Vehicle> {
  const current = await need(id);
  const patch = cleanFacts(input);
  if (patch.name === "" && current.status === "published") throw new JournalError("invalid_input", "上架中的車需要車名。");
  const next = { ...current, ...patch };
  const columns: Partial<Row> = { ...factColumns(patch), ...(patch.name !== undefined && current.kind === "new" ? { catalog_id: catalogMatch(next.name) } : {}) };
  // Once a fact has been given, the leftover numbers were about that.
  if (patch.priceTwd !== undefined || patch.mileageKm !== undefined || patch.year !== undefined) {
    const said = [next.priceTwd, next.mileageKm, next.year].map(String);
    const left = current.unresolved.filter((u) => !said.includes(u.replace(/\D/g, "")));
    columns.unresolved = next.priceTwd !== null && (next.kind === "new" || next.mileageKm !== null) ? [] : left;
  }
  const saved = await change(id, ["draft", "published", "sold", "unlisted"], columns);
  if (!saved) throw NOT_FOUND();
  return saved;
}

/** Numbers out of range are refused, not adjusted. */
export function cleanFacts(input: Partial<Record<keyof VehicleFacts, unknown>>): Partial<VehicleFacts> {
  const out: Partial<VehicleFacts> = {};
  const labels = { year: "年份", displacementCc: "排氣量", mileageKm: "里程", priceTwd: "價格" } as const;
  for (const key of Object.keys(labels) as (keyof typeof labels)[]) {
    if (input[key] === undefined) continue;
    if (input[key] === null || input[key] === "") out[key] = null;
    else {
      const n = Number(input[key]);
      if (!VALID[key](n)) throw new JournalError("invalid_input", `${labels[key]}看起來不對，請再確認。`);
      out[key] = n;
    }
  }
  const text = (key: "name" | "brand" | "color" | "note", max: number) => {
    if (typeof input[key] !== "string") return;
    const value = (input[key] as string).trim();
    out[key] = (key === "note" ? redactSensitive(value) : value.replace(PLATE, "").trim()).slice(0, max);
  };
  text("name", 60);
  text("brand", 40);
  text("color", 40);
  text("note", 600);
  if (out.name !== undefined && out.brand === undefined) out.brand = brandOf(out.name);
  return out;
}

const CLOSED = "這台車已不是草稿，要加照片請到後台。";

export async function addPhotoToVehicle(id: string, input: { data: Buffer; mimeType: string }, arrival: Arrival = {}) {
  const v = await need(id);
  const known = arrival.sourceKey && v.photos.find((p) => p.sourceKey === arrival.sourceKey);
  if (known) return { vehicle: v, photo: known, added: false };
  if (v.status !== "draft") throw new JournalError("invalid_state", CLOSED);
  if (v.photos.length >= MAX_PHOTOS_PER_DRAFT) throw new JournalError("too_many_photos", `每台車最多 ${MAX_PHOTOS_PER_DRAFT} 張照片。`);
  const clean = await preparePhoto(input);
  const photoId = `jp_${randomUUID().replaceAll("-", "")}`;
  const { kept, settle } = await keepPhoto("vehicle_photos", photoId, `vehicles/${id}`, clean);
  return attach({
    id: photoId, vehicleId: id, ...kept, sortOrder: arrival.sentAt || arrival.setId ? 0 : v.photos.length,
    exifStripped: true, createdAt: now(), sourceKey: arrival.sourceKey ?? null, sentAt: arrival.sentAt ?? null,
    setId: arrival.setId ?? null, setIndex: arrival.setIndex ?? null, sha256: clean.sha256,
  }, dropPhoto, settle);
}

/** A photo that is being moved keeps its file (`drop` does nothing) until the old place lets go. */
async function attach(photo: VehiclePhoto, drop: typeof dropPhoto = async () => {}, settle = async () => {}) {
  const added = await photos.insert(photoRow(photo));
  if (added) await settle();
  else await drop(photo.id, photo.storagePath);
  const vehicle = await need(photo.vehicleId);
  // Published while this one was on its way: nobody has checked it, so it must not appear.
  if (added && vehicle.status !== "draft") {
    await photos.remove({ id: photo.id });
    await drop(photo.id, photo.storagePath);
    throw new JournalError("invalid_state", CLOSED);
  }
  if (added && vehicle.plateChecked) await change(vehicle.id, ["draft"], { plate_checked: false });
  return { vehicle, photo, added };
}

export async function removeVehiclePhoto(id: string, photoId: string): Promise<Vehicle> {
  const v = await need(id);
  const photo = v.photos.find((p) => p.id === photoId);
  if (!photo) throw new JournalError("not_found", "找不到照片。");
  if (v.status === "published" && v.photos.length === 1) throw new JournalError("invalid_state", "上架中的車至少要留一張照片。");
  await photos.remove({ id: photoId });
  await dropPhoto(photo.id, photo.storagePath);
  return need(id);
}

export async function setVehicleCover(id: string, photoId: string): Promise<Vehicle> {
  const v = await need(id);
  if (!v.photos.some((p) => p.id === photoId)) throw new JournalError("not_found", "找不到照片。");
  if (v.photos[0].id !== photoId) await photos.update({ id: photoId }, { sort_order: Math.min(...v.photos.map((p) => p.sortOrder)) - 1 });
  return need(id);
}

/** 「這些是二手車的照片」: takes photos over from a journal draft. */
export async function takePhotosFromJournal(id: string, draftId: string, photoIds: string[]): Promise<number> {
  return movePhotosFromDraft(draftId, photoIds, async (p) => (await attach({ ...p, vehicleId: id })).added);
}

/** Photos of the next bike that were still being collected under the previous one. */
export async function movePhotosBetweenVehicles(fromId: string, toId: string, photoIds: string[]): Promise<number> {
  const [from, to] = [await need(fromId), await need(toId)];
  if (from.status !== "draft") return 0;
  let moved = 0;
  for (const p of from.photos.filter((p) => photoIds.includes(p.id))) {
    if (to.photos.some((q) => (p.sha256 && q.sha256 === p.sha256) || (p.sourceKey && q.sourceKey === p.sourceKey))) {
      await photos.remove({ id: p.id });
      await dropPhoto(p.id, p.storagePath);
    } else moved += (await photos.update({ id: p.id, vehicle_id: fromId }, { vehicle_id: toId })).length;
  }
  if (!moved) return 0;
  // Published meanwhile: nobody has checked these, so they go back.
  if ((await need(toId)).status !== "draft") {
    await photos.update({ id: { in: photoIds }, vehicle_id: toId }, { vehicle_id: fromId });
    throw new JournalError("invalid_state", CLOSED);
  }
  await change(toId, ["draft"], { plate_checked: false });
  return moved;
}

/** The owner took the photo back in LINE. Only drafts: what is public is handled in the console. */
export async function dropVehiclePhotoBySource(ownerRef: string, sourceKey: string): Promise<void> {
  for (const p of await photos.find({ source_key: sourceKey })) {
    const v = await getVehicle(p.vehicle_id);
    if (v?.status === "draft" && v.ownerRef === ownerRef) await removeVehiclePhoto(v.id, p.id);
  }
}

/** 「這是維修日誌」: the way back. The listing draft is cancelled. */
export async function givePhotosToJournal(id: string, draftId: string): Promise<number> {
  const v = await need(id);
  if (v.status !== "draft") throw new JournalError("invalid_state", "這台車已上架，照片不能再改放日誌。");
  let moved = 0;
  for (const p of v.photos) {
    const { added } = await attachPhoto({ ...p, draftId });
    await photos.remove({ id: p.id });
    if (added) moved++;
    else await dropPhoto(p.id, p.storagePath);
  }
  await change(id, ["draft"], { status: "cancelled" });
  return moved;
}

/** One tap. `seen` is the photo fingerprint of the card that was tapped. */
export async function publishVehicle(id: string, options: { confirmPrivacy?: boolean; instagram?: boolean; seen?: string } = {}): Promise<Vehicle> {
  const v = await need(id);
  if (v.status === "published") {
    if (options.instagram && (v.igStatus === "not_configured" || v.igStatus === "skipped")) return (await change(id, ["published"], { ig_status: "pending" }))!;
    return v;
  }
  if (v.status !== "draft") throw new JournalError("invalid_state", v.status === "cancelled" ? "這份草稿已取消。" : "這台車已售出或下架，請用「重新上架」。");
  if (!v.name) throw new JournalError("invalid_input", "還沒有車名。請傳「車名 勁戰 125」。");
  if (!v.photos.length) throw new JournalError("no_photos", "至少需要一張照片才能上架。");
  if (!v.plateChecked && !options.confirmPrivacy) throw new JournalError("privacy_unconfirmed", "請先確認照片未露出車牌與人臉。");
  const seen = options.seen ?? photoDigest(v.photos);
  const changed = () => new JournalError("stale_preview", "照片在預覽後有變動，請再看一次新的預覽。");
  if (photoDigest(v.photos) !== seen) throw changed();
  const live = await change(id, ["draft"], {
    status: "published", plate_checked: true, published_at: now(), ...(options.instagram ? { ig_status: "pending" as const } : {}),
  });
  if (!live) return need(id);
  if (photoDigest(live.photos) !== seen) {
    await change(id, ["published"], { status: "draft", plate_checked: false, published_at: null, ig_status: v.igStatus });
    throw changed();
  }
  return live;
}

/** 已售出, 下架 and back again. The public pages read this on the next request. */
export async function setVehicleStatus(id: string, to: "sold" | "unlisted" | "published"): Promise<Vehicle> {
  const from: Record<typeof to, VehicleStatus[]> = {
    sold: ["published", "unlisted"], unlisted: ["published", "sold"], published: ["sold", "unlisted"],
  };
  const saved = await change(id, from[to], { status: to, sold_at: to === "sold" ? now() : null });
  if (saved) return saved;
  const v = await need(id);
  if (v.status !== to) throw new JournalError("invalid_state", "這台車還沒有上架。");
  return v;
}

export async function cancelVehicle(id: string): Promise<Vehicle> {
  const saved = await change(id, ["draft"], { status: "cancelled" });
  if (saved) return saved;
  const v = await need(id);
  if (v.status !== "cancelled") throw new JournalError("invalid_state", "已上架的車請用「下架」。");
  return v;
}

/** Written by the Instagram queue only. */
export async function recordVehicleInstagram(id: string, igStatus: Vehicle["igStatus"], permalink?: string | null) {
  await vehicles.update({ id }, { ig_status: igStatus, ...(permalink ? { ig_permalink: permalink } : {}) });
}

export async function getVehicleByPhoto(photoId: string): Promise<Vehicle | null> {
  const [photo] = await photos.find({ id: photoId });
  return photo ? getVehicle(photo.vehicle_id) : null;
}

export async function listVehicles(statuses: VehicleStatus[], ownerRef?: string): Promise<Vehicle[]> {
  return withPhotos(await vehicles.find({ status: { in: statuses }, ...(ownerRef ? { owner_ref: ownerRef } : {}) }, { order: "updated_at", ascending: false, limit: 200 }));
}

export function toPublic(v: Vehicle): PublicVehicle {
  const { id, kind, name, brand, year, displacementCc, mileageKm, priceTwd, color, note, catalogId, igPermalink, publishedAt, updatedAt } = v;
  return {
    id, kind, name, brand, year, displacementCc, mileageKm, priceTwd, color, note, catalogId, igPermalink, publishedAt, updatedAt,
    sold: v.status === "sold",
    photos: v.photos.map((p) => ({ id: p.id, src: p.publicUrl, width: p.width ?? 1200, height: p.height ?? 900 })),
  };
}

/** For sale first, newest on top; then what was sold in the last month. */
export async function listPublicVehicles(kind?: VehicleKind): Promise<PublicVehicle[]> {
  const rows = await vehicles.find({ status: { in: ["published", "sold"] }, ...(kind ? { kind } : {}) }, { order: "published_at", ascending: false, limit: 200, patience: PUBLIC_PATIENCE });
  const cutoff = Date.now() - SOLD_SHOWN_DAYS * 86_400_000;
  const shown = rows.filter((r) => r.status === "published" || (r.sold_at !== null && Date.parse(r.sold_at) > cutoff));
  return (await withPhotos(shown, PUBLIC_PATIENCE)).map(toPublic).sort((a, b) => Number(a.sold) - Number(b.sold));
}

export async function getPublicVehicle(kind: VehicleKind, id: string): Promise<PublicVehicle | null> {
  const v = await getVehicle(id, PUBLIC_PATIENCE);
  return v && v.kind === kind && (v.status === "published" || v.status === "sold") ? toPublic(v) : null;
}

/** 「勁戰 已售出」: the listings whose name contains every word. */
export function matchVehicles(list: Vehicle[], words: string): Vehicle[] {
  const parts = words.toUpperCase().split(/\s+/).filter(Boolean);
  return list.filter((v) => {
    const hay = `${v.name} ${v.brand} ${v.year ?? ""} ${v.color} ${v.id}`.toUpperCase();
    return parts.every((p) => hay.includes(p));
  });
}
