export type JournalSource = "line" | "shortcut" | "admin";
export type JournalStatus = "collecting" | "preview_ready" | "published" | "cancelled";
export type IgStatus = "not_configured" | "pending" | "published" | "skipped" | "failed";

export type JournalPhoto = {
  id: string;
  draftId: string;
  storagePath: string;
  publicUrl: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  sortOrder: number;
  exifStripped: boolean;
  createdAt: string;
};

export type JournalDraft = {
  id: string;
  source: JournalSource;
  ownerRef: string;
  batchDate: string; // Asia/Taipei YYYY-MM-DD
  status: JournalStatus;
  rawNotes: string;
  bikeModel: string;
  serviceTags: string[];
  title: string;
  slug: string | null;
  summary: string;
  bodyMarkdown: string;
  igCaption: string;
  igHashtags: string[];
  igStatus: IgStatus;
  igMediaId: string | null;
  plateChecked: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  photos: JournalPhoto[];
};

export type JournalCopy = {
  title: string;
  slug: string;
  summary: string;
  bodyMarkdown: string;
  bikeModel: string;
  serviceTags: string[];
  igCaption: string;
  igHashtags: string[];
  /** Google Business Profile update. Derived from the note, never stored. */
  gbpPost: string;
  /** First-person Threads note. Derived from the note, never stored. */
  threadsPost: string;
};

export class JournalError extends Error {
  constructor(
    public readonly code:
      | "not_found"
      | "invalid_state"
      | "privacy_unconfirmed"
      | "no_photos"
      | "too_many_photos"
      | "invalid_input",
    message: string,
  ) {
    super(message);
    this.name = "JournalError";
  }
}

export const MAX_PHOTOS_PER_DRAFT = 20;

/** Asia/Taipei calendar date (YYYY-MM-DD) for the given instant. */
export function taipeiDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function sourceLabel(source: JournalSource): string {
  return source === "line" ? "LINE 傳圖" : source === "shortcut" ? "iPhone 相簿捷徑" : "後台上傳";
}
