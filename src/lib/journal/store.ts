// Unified journal persistence. LINE webhook, iPhone Shortcut upload and the
// admin console all go through these functions, so every photo is stripped
// of EXIF/GPS exactly once, at the store boundary.
//
// Backend selection:
//   SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY set -> Postgres + Storage bucket
//   otherwise                                     -> process-local memory store
//     (seeded with three real workshop posts so /journal works out of the box)

import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buildDeterministicCopy, generateJournalCopy } from "@/lib/journal/copywriter";
import { casePhoto } from "@/lib/photos";
import { stripExifMetadata } from "@/lib/journal/exif";
import {
  JournalError,
  MAX_PHOTOS_PER_DRAFT,
  taipeiDate,
  type IgStatus,
  type JournalDraft,
  type JournalPhoto,
  type JournalSource,
  type JournalStatus,
} from "@/lib/journal/types";

export const JOURNAL_BUCKET = "journal-photos";
export const CONSENT_VERSION = "2026-12-line-v1";

export type LineBinding = {
  lineUserId: string;
  role: string;
  displayName: string | null;
  serviceReminderOptIn: boolean;
  promoOptIn: boolean;
  consentVersion: string | null;
  consentUpdatedAt: string | null;
  followedAt: string;
  unfollowedAt: string | null;
};

type DraftPatch = Partial<Omit<JournalDraft, "id" | "photos" | "createdAt">>;

type PhotoBlob = { data: Buffer; mimeType: string; draftId: string };

interface Backend {
  readonly mode: "supabase" | "memory";
  recordEvent(id: string, type: string, userId: string | null): Promise<boolean>;
  upsertBinding(userId: string, displayName: string | null, now: string): Promise<void>;
  unfollow(userId: string, now: string): Promise<void>;
  getBinding(userId: string): Promise<LineBinding | null>;
  getDraft(id: string): Promise<JournalDraft | null>;
  tryInsertDraft(draft: JournalDraft): Promise<boolean>;
  saveDraft(id: string, patch: DraftPatch): Promise<JournalDraft>;
  listDrafts(statuses: JournalStatus[]): Promise<JournalDraft[]>;
  findBySlug(slug: string): Promise<JournalDraft | null>;
  insertPhoto(photo: JournalPhoto, data: Buffer): Promise<JournalPhoto>;
  deletePhoto(photo: JournalPhoto): Promise<void>;
  readPhoto(id: string): Promise<PhotoBlob | null>;
}

const ACTIVE: JournalStatus[] = ["collecting", "preview_ready"];

// ---------------------------------------------------------------------------
// Memory backend
// ---------------------------------------------------------------------------

type MemoryState = {
  events: Map<string, { type: string; userId: string | null; at: string }>;
  bindings: Map<string, LineBinding>;
  drafts: Map<string, JournalDraft>;
  blobs: Map<string, PhotoBlob>;
};

const clone = <T>(value: T): T => structuredClone(value);

const SEED_POSTS: { id: string; date: string; notes: string; folder: string; files: string[] }[] = [
  {
    id: "jd_seed_vespa_gts300",
    date: "2026-11-14",
    folder: "vespa-gts300-major-service",
    files: ["04.jpg", "05.jpg", "07.jpg", "10.jpg", "13.jpg"], // 01.jpg shows a (scribbled over) plate
    notes:
      "偉士牌 GTS300 大保養，含冷卻液排放補充、機油濾芯更換、空氣濾清器更換。\n傳動系統保養：普利珠、傳動皮帶、滾輪組檢查與更換，前後煞車油更換。\n作業後完整路試，確認各系統正常運作。",
  },
  {
    id: "jd_seed_carburetor",
    date: "2026-11-28",
    folder: "carburetor-maintenance",
    files: ["05.jpg", "03.jpg", "07.jpg"], // 01.jpg shows a (blurred) plate
    notes:
      "閒置五年的車送廠，化油器油道堵塞、浮筒室積碳、油針磨耗。\n完整拆解後超音波清洗，更換油嘴與浮筒針，重新調整混合比，恢復正常怠速與加速反應。",
  },
  {
    id: "jd_seed_valve",
    date: "2026-12-12",
    folder: "valve-replacement",
    files: ["02.jpg", "03.jpg"], // 01.jpg shows a (blurred) plate
    notes:
      "長距離高負載騎乘，汽門與座面早期磨耗。\n拆缸頭更換進排氣汽門組，研磨汽門座面確保氣密，更換汽門油封，重新組裝並調整汽門間隙至標準值。",
  },
];

const dimensions = ({ width, height }: { width: number; height: number }) => ({ width, height });

function seedDrafts(): Map<string, JournalDraft> {
  const drafts = new Map<string, JournalDraft>();
  for (const seed of SEED_POSTS) {
    const copy = buildDeterministicCopy({
      rawNotes: seed.notes,
      photoCount: seed.files.length,
      batchDate: seed.date,
    });
    const at = `${seed.date}T10:00:00.000Z`;
    drafts.set(seed.id, {
      id: seed.id,
      source: "admin",
      ownerRef: "seed:workshop",
      batchDate: seed.date,
      status: "published",
      rawNotes: seed.notes,
      ...copy,
      igStatus: "not_configured",
      igMediaId: null,
      plateChecked: true,
      publishedAt: at,
      createdAt: at,
      updatedAt: at,
      photos: seed.files.map((file, i) => ({
        id: `${seed.id}_p${i + 1}`,
        draftId: seed.id,
        storagePath: `public/cases/${seed.folder}/${file}`,
        publicUrl: `/cases/${seed.folder}/${file}`,
        mimeType: "image/jpeg",
        ...dimensions(casePhoto(`/cases/${seed.folder}/${file}`, "")),
        sortOrder: i,
        exifStripped: true,
        createdAt: at,
      })),
    });
  }
  return drafts;
}

const g = globalThis as typeof globalThis & { __hfdJournalMemory?: MemoryState };

function memoryState(): MemoryState {
  g.__hfdJournalMemory ??= {
    events: new Map(),
    bindings: new Map(),
    drafts: seedDrafts(),
    blobs: new Map(),
  };
  return g.__hfdJournalMemory;
}

class MemoryBackend implements Backend {
  readonly mode = "memory" as const;
  private get s() {
    return memoryState();
  }
  async recordEvent(id: string, type: string, userId: string | null) {
    if (this.s.events.has(id)) return false;
    this.s.events.set(id, { type, userId, at: new Date().toISOString() });
    // Bound memory: keep the most recent 5,000 event ids.
    if (this.s.events.size > 5000) this.s.events.delete(this.s.events.keys().next().value!);
    return true;
  }
  async upsertBinding(userId: string, displayName: string | null, now: string) {
    const prev = this.s.bindings.get(userId);
    this.s.bindings.set(userId, {
      lineUserId: userId,
      role: prev?.role ?? "rider",
      displayName: displayName ?? prev?.displayName ?? null,
      serviceReminderOptIn: prev?.unfollowedAt ? false : (prev?.serviceReminderOptIn ?? false),
      promoOptIn: prev?.unfollowedAt ? false : (prev?.promoOptIn ?? false),
      consentVersion: prev?.consentVersion ?? null,
      consentUpdatedAt: prev?.consentUpdatedAt ?? null,
      followedAt: now,
      unfollowedAt: null,
    });
  }
  async unfollow(userId: string, now: string) {
    const prev = this.s.bindings.get(userId);
    if (!prev) return;
    this.s.bindings.set(userId, {
      ...prev,
      serviceReminderOptIn: false,
      promoOptIn: false,
      consentVersion: CONSENT_VERSION,
      consentUpdatedAt: now,
      unfollowedAt: now,
    });
  }
  async getBinding(userId: string) {
    const b = this.s.bindings.get(userId);
    return b ? clone(b) : null;
  }
  async getDraft(id: string) {
    const d = this.s.drafts.get(id);
    return d ? clone(d) : null;
  }
  async tryInsertDraft(draft: JournalDraft) {
    if (this.s.drafts.has(draft.id)) return false;
    this.s.drafts.set(draft.id, clone(draft));
    return true;
  }
  async saveDraft(id: string, patch: DraftPatch) {
    const d = this.s.drafts.get(id);
    if (!d) throw new JournalError("not_found", "找不到草稿。");
    if (patch.slug && [...this.s.drafts.values()].some((x) => x.id !== id && x.slug === patch.slug))
      throw new JournalError("invalid_input", "網址代稱已被使用。");
    Object.assign(d, clone(patch), { updatedAt: new Date().toISOString() });
    return clone(d);
  }
  async listDrafts(statuses: JournalStatus[]) {
    return [...this.s.drafts.values()].filter((d) => statuses.includes(d.status)).map(clone);
  }
  async findBySlug(slug: string) {
    const d = [...this.s.drafts.values()].find((x) => x.slug === slug);
    return d ? clone(d) : null;
  }
  async insertPhoto(photo: JournalPhoto, data: Buffer) {
    const d = this.s.drafts.get(photo.draftId);
    if (!d) throw new JournalError("not_found", "找不到草稿。");
    const stored = { ...photo, publicUrl: `/api/journal/photos/${photo.id}` };
    this.s.blobs.set(photo.id, { data, mimeType: photo.mimeType, draftId: photo.draftId });
    d.photos.push(clone(stored));
    d.updatedAt = new Date().toISOString();
    return clone(stored);
  }
  async deletePhoto(photo: JournalPhoto) {
    const d = this.s.drafts.get(photo.draftId);
    if (d) d.photos = d.photos.filter((p) => p.id !== photo.id);
    this.s.blobs.delete(photo.id);
  }
  async readPhoto(id: string) {
    return this.s.blobs.get(id) ?? null;
  }
}

// ---------------------------------------------------------------------------
// Supabase backend
// ---------------------------------------------------------------------------

type DraftRow = {
  id: string;
  source: JournalSource;
  owner_ref: string;
  batch_date: string;
  status: JournalStatus;
  raw_notes: string;
  bike_model: string;
  service_tags: string[];
  title: string;
  slug: string | null;
  summary: string;
  body_markdown: string;
  ig_caption: string;
  ig_hashtags: string[];
  ig_status: IgStatus;
  ig_media_id: string | null;
  plate_checked: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  journal_photos?: PhotoRow[];
};

type PhotoRow = {
  id: string;
  draft_id: string;
  storage_path: string;
  public_url: string;
  mime_type: string;
  width: number | null;
  height: number | null;
  sort_order: number;
  exif_stripped: boolean;
  created_at: string;
};

function rowToPhoto(r: PhotoRow): JournalPhoto {
  return {
    id: r.id,
    draftId: r.draft_id,
    storagePath: r.storage_path,
    publicUrl: r.public_url,
    mimeType: r.mime_type,
    width: r.width,
    height: r.height,
    sortOrder: r.sort_order,
    exifStripped: r.exif_stripped,
    createdAt: r.created_at,
  };
}

function rowToDraft(r: DraftRow): JournalDraft {
  return {
    id: r.id,
    source: r.source,
    ownerRef: r.owner_ref,
    batchDate: r.batch_date,
    status: r.status,
    rawNotes: r.raw_notes,
    bikeModel: r.bike_model,
    serviceTags: r.service_tags ?? [],
    title: r.title,
    slug: r.slug,
    summary: r.summary,
    bodyMarkdown: r.body_markdown,
    igCaption: r.ig_caption,
    igHashtags: r.ig_hashtags ?? [],
    igStatus: r.ig_status,
    igMediaId: r.ig_media_id,
    plateChecked: r.plate_checked,
    publishedAt: r.published_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    photos: sortPhotos((r.journal_photos ?? []).map(rowToPhoto)),
  };
}

const PATCH_COLUMNS: Record<string, string> = {
  source: "source",
  ownerRef: "owner_ref",
  batchDate: "batch_date",
  status: "status",
  rawNotes: "raw_notes",
  bikeModel: "bike_model",
  serviceTags: "service_tags",
  title: "title",
  slug: "slug",
  summary: "summary",
  bodyMarkdown: "body_markdown",
  igCaption: "ig_caption",
  igHashtags: "ig_hashtags",
  igStatus: "ig_status",
  igMediaId: "ig_media_id",
  plateChecked: "plate_checked",
  publishedAt: "published_at",
  updatedAt: "updated_at",
};

function patchToRow(patch: DraftPatch): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch))
    if (key in PATCH_COLUMNS && value !== undefined) row[PATCH_COLUMNS[key]] = value;
  return row;
}

const SELECT_DRAFT = "*, journal_photos(*)";

class SupabaseBackend implements Backend {
  readonly mode = "supabase" as const;
  constructor(private readonly db: SupabaseClient) {}

  private fail(error: { message: string } | null): never {
    throw new Error(`journal store: ${error?.message ?? "unknown error"}`);
  }

  async recordEvent(id: string, type: string, userId: string | null) {
    const { error } = await this.db
      .from("line_webhook_events")
      .insert({ webhook_event_id: id, event_type: type, source_user_id: userId });
    if (!error) return true;
    if (error.code === "23505") return false;
    this.fail(error);
  }
  async upsertBinding(userId: string, displayName: string | null, now: string) {
    const existing = await this.getBinding(userId);
    const row = {
      line_user_id: userId,
      display_name: displayName ?? existing?.displayName ?? null,
      followed_at: now,
      unfollowed_at: null,
      ...(existing?.unfollowedAt ? { service_reminder_opt_in: false, promo_opt_in: false } : {}),
    };
    const { error } = await this.db.from("line_bindings").upsert(row, { onConflict: "line_user_id" });
    if (error) this.fail(error);
  }
  async unfollow(userId: string, now: string) {
    const { error } = await this.db
      .from("line_bindings")
      .update({
        unfollowed_at: now,
        service_reminder_opt_in: false,
        promo_opt_in: false,
        consent_version: CONSENT_VERSION,
        consent_updated_at: now,
      })
      .eq("line_user_id", userId);
    if (error) this.fail(error);
  }
  async getBinding(userId: string) {
    const { data, error } = await this.db
      .from("line_bindings")
      .select("*")
      .eq("line_user_id", userId)
      .maybeSingle();
    if (error) this.fail(error);
    if (!data) return null;
    return {
      lineUserId: data.line_user_id,
      role: data.role,
      displayName: data.display_name,
      serviceReminderOptIn: data.service_reminder_opt_in,
      promoOptIn: data.promo_opt_in,
      consentVersion: data.consent_version,
      consentUpdatedAt: data.consent_updated_at,
      followedAt: data.followed_at,
      unfollowedAt: data.unfollowed_at,
    } satisfies LineBinding;
  }
  async getDraft(id: string) {
    const { data, error } = await this.db.from("journal_drafts").select(SELECT_DRAFT).eq("id", id).maybeSingle();
    if (error) this.fail(error);
    return data ? rowToDraft(data as DraftRow) : null;
  }
  async tryInsertDraft(draft: JournalDraft) {
    const row = { id: draft.id, ...patchToRow({ ...draft, updatedAt: undefined }) };
    const { error } = await this.db.from("journal_drafts").insert(row);
    if (!error) return true;
    if (error.code === "23505") return false;
    this.fail(error);
  }
  async saveDraft(id: string, patch: DraftPatch) {
    const { error } = await this.db.from("journal_drafts").update(patchToRow(patch)).eq("id", id);
    if (error) {
      if (error.code === "23505") throw new JournalError("invalid_input", "網址代稱已被使用。");
      this.fail(error);
    }
    const draft = await this.getDraft(id);
    if (!draft) throw new JournalError("not_found", "找不到草稿。");
    return draft;
  }
  async listDrafts(statuses: JournalStatus[]) {
    const { data, error } = await this.db
      .from("journal_drafts")
      .select(SELECT_DRAFT)
      .in("status", statuses)
      .order("updated_at", { ascending: false })
      .limit(200)
      .abortSignal(AbortSignal.timeout(2000))
      .retry(false);
    if (error) this.fail(error);
    return (data as DraftRow[]).map(rowToDraft);
  }
  async findBySlug(slug: string) {
    const { data, error } = await this.db
      .from("journal_drafts")
      .select(SELECT_DRAFT)
      .eq("slug", slug)
      .abortSignal(AbortSignal.timeout(2000))
      .retry(false);
    if (error) this.fail(error);
    // Only a successful empty collection proves absence. A bodyless gateway
    // response can otherwise be normalized to null by maybeSingle().
    if (!Array.isArray(data) || data.length > 1) this.fail(null);
    return data.length ? rowToDraft(data[0] as DraftRow) : null;
  }
  async insertPhoto(photo: JournalPhoto, data: Buffer) {
    const bucket = this.db.storage.from(JOURNAL_BUCKET);
    const upload = await bucket.upload(photo.storagePath, data, {
      contentType: photo.mimeType,
      upsert: false,
      cacheControl: "31536000",
    });
    if (upload.error) this.fail(upload.error);
    const publicUrl = bucket.getPublicUrl(photo.storagePath).data.publicUrl;
    const stored = { ...photo, publicUrl };
    const { error } = await this.db.from("journal_photos").insert({
      id: stored.id,
      draft_id: stored.draftId,
      storage_path: stored.storagePath,
      public_url: stored.publicUrl,
      mime_type: stored.mimeType,
      width: stored.width,
      height: stored.height,
      sort_order: stored.sortOrder,
      exif_stripped: stored.exifStripped,
    });
    if (error) {
      await bucket.remove([photo.storagePath]);
      this.fail(error);
    }
    return stored;
  }
  async deletePhoto(photo: JournalPhoto) {
    const { error } = await this.db.from("journal_photos").delete().eq("id", photo.id);
    if (error) this.fail(error);
    await this.db.storage.from(JOURNAL_BUCKET).remove([photo.storagePath]);
  }
  async readPhoto() {
    return null; // Served directly from the public Storage bucket.
  }
}

// ---------------------------------------------------------------------------
// Backend selection
// ---------------------------------------------------------------------------

let supabaseBackend: SupabaseBackend | null = null;
let supabaseKey = "";
const memoryBackend = new MemoryBackend();

function backend(): Backend {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return memoryBackend;
  if (!supabaseBackend || supabaseKey !== `${url}|${key}`) {
    supabaseBackend = new SupabaseBackend(
      createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    );
    supabaseKey = `${url}|${key}`;
  }
  return supabaseBackend;
}

export function getStorageMode(): "supabase" | "memory" {
  return backend().mode;
}

/** Test-only: reset the process-local store to its seeded state. */
export function resetMemoryJournalStore() {
  g.__hfdJournalMemory = undefined;
}

// ---------------------------------------------------------------------------
// LINE bookkeeping
// ---------------------------------------------------------------------------

/** Returns true the first time an event id is seen, false for replays. */
export async function recordWebhookEventOnce(event: {
  webhookEventId: string;
  type: string;
  sourceUserId?: string | null;
}): Promise<boolean> {
  return backend().recordEvent(event.webhookEventId, event.type, event.sourceUserId ?? null);
}

export async function upsertLineBinding(input: { lineUserId: string; displayName?: string | null }) {
  await backend().upsertBinding(input.lineUserId, input.displayName ?? null, new Date().toISOString());
}

export async function markLineUnfollowed(lineUserId: string) {
  await backend().unfollow(lineUserId, new Date().toISOString());
}

export async function getLineBinding(lineUserId: string) {
  return backend().getBinding(lineUserId);
}

// ---------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------

function sortPhotos(photos: JournalPhoto[]) {
  return [...photos].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
}

function draftIdFor(ownerRef: string, batchDate: string, n: number) {
  const h = createHash("sha256").update(ownerRef).digest("hex").slice(0, 10);
  return `jd_${batchDate.replaceAll("-", "")}_${h}_${n}`;
}

async function requireDraft(id: string): Promise<JournalDraft> {
  const draft = await backend().getDraft(id);
  if (!draft) throw new JournalError("not_found", "找不到草稿。");
  return draft;
}

export async function getDraft(id: string) {
  return backend().getDraft(id);
}

/**
 * Returns the owner's collecting/preview draft for the given Taipei date, or
 * creates one. Draft ids are deterministic per owner+date+sequence so two
 * concurrent webhook deliveries converge on the same draft.
 */
export async function getOrCreateTodayDraft(input: {
  source: JournalSource;
  ownerRef: string;
  batchDate?: string;
  now?: Date;
}): Promise<JournalDraft> {
  const batchDate = input.batchDate ?? taipeiDate(input.now);
  const b = backend();
  for (let n = 1; n <= 50; n++) {
    const id = draftIdFor(`${input.source}|${input.ownerRef}`, batchDate, n);
    const existing = await b.getDraft(id);
    if (existing) {
      if (ACTIVE.includes(existing.status)) return existing;
      continue;
    }
    const at = new Date().toISOString();
    const fresh: JournalDraft = {
      id,
      source: input.source,
      ownerRef: input.ownerRef,
      batchDate,
      status: "collecting",
      rawNotes: "",
      bikeModel: "",
      serviceTags: [],
      title: "",
      slug: null,
      summary: "",
      bodyMarkdown: "",
      igCaption: "",
      igHashtags: [],
      igStatus: "not_configured",
      igMediaId: null,
      plateChecked: false,
      publishedAt: null,
      createdAt: at,
      updatedAt: at,
      photos: [],
    };
    if (await b.tryInsertDraft(fresh)) return fresh;
    const raced = await b.getDraft(id);
    if (raced && ACTIVE.includes(raced.status)) return raced;
  }
  throw new JournalError("invalid_state", "今天的草稿數量已達上限。");
}

/** Latest collecting/preview draft for an owner (any date). */
export async function getActiveDraftForOwner(ownerRef: string): Promise<JournalDraft | null> {
  const drafts = (await backend().listDrafts(ACTIVE)).filter((d) => d.ownerRef === ownerRef);
  drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return drafts[0] ?? null;
}

/** Strips EXIF/GPS, validates, stores and attaches one photo. */
export async function addPhotoToDraft(
  draftId: string,
  input: { data: Buffer; mimeType: string },
): Promise<{ draft: JournalDraft; photo: JournalPhoto }> {
  const draft = await requireDraft(draftId);
  if (!ACTIVE.includes(draft.status))
    throw new JournalError("invalid_state", "這份草稿已發布或取消，無法再加照片。");
  if (draft.photos.length >= MAX_PHOTOS_PER_DRAFT)
    throw new JournalError("too_many_photos", `每篇最多 ${MAX_PHOTOS_PER_DRAFT} 張照片。`);
  const clean = stripExifMetadata(input.data, input.mimeType);
  const id = `jp_${randomUUID().replaceAll("-", "")}`;
  const ext = clean.mimeType === "image/png" ? "png" : clean.mimeType === "image/webp" ? "webp" : "jpg";
  const photo: JournalPhoto = {
    id,
    draftId,
    storagePath: `${draftId}/${id}.${ext}`,
    publicUrl: "",
    mimeType: clean.mimeType,
    width: clean.width,
    height: clean.height,
    sortOrder: draft.photos.length,
    exifStripped: true,
    createdAt: new Date().toISOString(),
  };
  const b = backend();
  const stored = await b.insertPhoto(photo, clean.buffer);
  // New photos make an existing preview stale.
  const next =
    draft.status === "preview_ready"
      ? await b.saveDraft(draftId, { status: "collecting" })
      : await requireDraft(draftId);
  return { draft: next, photo: stored };
}

export async function removePhotoFromDraft(draftId: string, photoId: string) {
  const draft = await requireDraft(draftId);
  const photo = draft.photos.find((p) => p.id === photoId);
  if (!photo) throw new JournalError("not_found", "找不到照片。");
  await backend().deletePhoto(photo);
  return requireDraft(draftId);
}

async function uniqueSlug(base: string, selfId: string): Promise<string> {
  for (let i = 1; i < 100; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const holder = await backend().findBySlug(candidate);
    if (!holder || holder.id === selfId) return candidate;
  }
  return `${base}-${selfId.slice(-6)}`;
}

async function applyCopy(draft: JournalDraft, variant?: number): Promise<JournalDraft> {
  const copy = await generateJournalCopy({
    rawNotes: draft.rawNotes,
    photoCount: draft.photos.length,
    batchDate: draft.batchDate,
    bikeModel: draft.bikeModel || undefined,
    variant,
  });
  const slug = draft.slug ?? (await uniqueSlug(copy.slug, draft.id));
  return backend().saveDraft(draft.id, {
    title: copy.title,
    summary: copy.summary,
    bodyMarkdown: copy.bodyMarkdown,
    bikeModel: copy.bikeModel,
    serviceTags: copy.serviceTags,
    igCaption: copy.igCaption,
    igHashtags: copy.igHashtags,
    slug,
    status: "preview_ready",
  });
}

/** Appends an owner note (optional) and (re)generates SEO + IG copy. */
export async function appendNoteAndGeneratePreview(
  draftId: string,
  note?: string,
  options: { bikeModel?: string } = {},
): Promise<JournalDraft> {
  let draft = await requireDraft(draftId);
  if (!ACTIVE.includes(draft.status))
    throw new JournalError("invalid_state", "這份草稿已發布或取消。");
  const text = (note ?? "").trim().slice(0, 2000);
  const patch: DraftPatch = {};
  if (text) patch.rawNotes = draft.rawNotes ? `${draft.rawNotes}\n${text}` : text;
  if (options.bikeModel?.trim()) patch.bikeModel = options.bikeModel.trim().slice(0, 40);
  if (Object.keys(patch).length) draft = await backend().saveDraft(draftId, patch);
  return applyCopy(draft);
}

/** "✏️ 重新整理文案": cycles to the next title variant. */
export async function regenerateDraftCopy(draftId: string): Promise<JournalDraft> {
  const draft = await requireDraft(draftId);
  if (!ACTIVE.includes(draft.status))
    throw new JournalError("invalid_state", "已發布或取消的草稿無法重新整理。");
  let current = -1;
  for (let v = 0; v < 3; v++) {
    const t = buildDeterministicCopy({
      rawNotes: draft.rawNotes,
      photoCount: draft.photos.length,
      batchDate: draft.batchDate,
      bikeModel: draft.bikeModel || undefined,
      variant: v,
    }).title;
    if (t === draft.title) current = v;
  }
  return applyCopy(draft, current + 1);
}

export async function publishDraft(
  draftId: string,
  options: { confirmPrivacy?: boolean; scheduleInstagram?: boolean } = {},
): Promise<JournalDraft> {
  let draft = await requireDraft(draftId);
  if (draft.status === "published") {
    if (options.scheduleInstagram && draft.igStatus === "not_configured")
      return backend().saveDraft(draftId, { igStatus: "pending" });
    return draft;
  }
  if (draft.status === "cancelled") throw new JournalError("invalid_state", "草稿已取消。");
  if (draft.photos.length === 0) throw new JournalError("no_photos", "至少需要一張照片才能發布。");
  if (!draft.plateChecked && !options.confirmPrivacy)
    throw new JournalError("privacy_unconfirmed", "請先確認照片未露出車牌與人臉。");
  if (!draft.title || !draft.slug) draft = await applyCopy(draft);
  return backend().saveDraft(draftId, {
    status: "published",
    plateChecked: true,
    publishedAt: new Date().toISOString(),
    ...(options.scheduleInstagram ? { igStatus: "pending" as const } : {}),
  });
}

export async function cancelDraft(draftId: string): Promise<JournalDraft> {
  const draft = await requireDraft(draftId);
  if (draft.status === "cancelled") return draft;
  if (draft.status === "published")
    throw new JournalError("invalid_state", "已發布的文章無法取消，請在後台處理。");
  return backend().saveDraft(draftId, { status: "cancelled" });
}

export async function listPublishedPosts(): Promise<JournalDraft[]> {
  const posts = await backend().listDrafts(["published"]);
  return posts.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
}

export async function getPublishedPostBySlug(slug: string): Promise<JournalDraft | null> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const draft = await backend().findBySlug(slug);
  return draft && draft.status === "published" ? draft : null;
}

export async function listDraftsForAdmin(): Promise<JournalDraft[]> {
  const drafts = await backend().listDrafts(["collecting", "preview_ready", "published"]);
  const rank: Record<JournalStatus, number> = { preview_ready: 0, collecting: 1, published: 2, cancelled: 3 };
  return drafts.sort((a, b) => rank[a.status] - rank[b.status] || b.updatedAt.localeCompare(a.updatedAt));
}

export type AdminDraftPatch = {
  title?: string;
  summary?: string;
  bodyMarkdown?: string;
  igCaption?: string;
  igHashtags?: string[];
  bikeModel?: string;
  plateChecked?: boolean;
};

export async function updateDraftForAdmin(draftId: string, input: AdminDraftPatch): Promise<JournalDraft> {
  const draft = await requireDraft(draftId);
  if (draft.status === "cancelled") throw new JournalError("invalid_state", "草稿已取消。");
  const patch: DraftPatch = {};
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
  if (input.title !== undefined) patch.title = str(input.title, 120);
  if (input.summary !== undefined) patch.summary = str(input.summary, 400);
  if (input.bodyMarkdown !== undefined) patch.bodyMarkdown = str(input.bodyMarkdown, 12000);
  if (input.igCaption !== undefined) patch.igCaption = str(input.igCaption, 2200);
  if (input.bikeModel !== undefined) patch.bikeModel = str(input.bikeModel, 40);
  if (Array.isArray(input.igHashtags))
    patch.igHashtags = input.igHashtags
      .filter((t): t is string => typeof t === "string")
      .map((t) => (t.startsWith("#") ? t : `#${t}`).replace(/\s+/g, "").slice(0, 40))
      .filter((t) => t.length > 1)
      .slice(0, 30);
  if (typeof input.plateChecked === "boolean") patch.plateChecked = input.plateChecked;
  for (const k of Object.keys(patch) as (keyof DraftPatch)[]) if (patch[k] === undefined) delete patch[k];
  if (draft.status === "published" && patch.plateChecked === false)
    throw new JournalError("invalid_input", "已發布文章的隱私確認無法撤銷。");
  if (draft.status === "published" && patch.title === "")
    throw new JournalError("invalid_input", "已發布文章需要標題。");
  return Object.keys(patch).length ? backend().saveDraft(draftId, patch) : draft;
}

/** Memory-mode photo bytes. Unpublished photos require `allowUnpublished`. */
export async function readStoredPhoto(photoId: string, options: { allowUnpublished?: boolean } = {}) {
  const blob = await backend().readPhoto(photoId);
  if (!blob) return null;
  if (!options.allowUnpublished) {
    const draft = await backend().getDraft(blob.draftId);
    if (!draft || draft.status !== "published") return null;
  }
  return blob;
}
