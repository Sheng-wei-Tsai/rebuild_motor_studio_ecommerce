// Photos on their way from the phone to the site.
//
// Each photo is made smaller on the phone first (a 12-megapixel photo becomes
// about half a megabyte), kept in the phone's own storage, and sent by itself
// with a number of its own. A lost connection, a closed page or a second try
// therefore costs one photo at most, and the site never stores one twice.

import type { PostType } from "@/lib/post/service";

const MAX_SIDE = 2048;
const MAX_BYTES = 4_300_000;
const AT_ONCE = 2;

export type LocalPhoto = {
  id: string;
  index: number;
  addedAt: number;
  blob: Blob | null;
  state: "waiting" | "sending" | "done" | "failed";
  message?: string;
  photoId?: string;
};
export type Batch = { id: string; type: PostType; day: string; createdAt: number; text: string; draftId?: string; photos: LocalPhoto[] };

/** randomUUID needs https; a phone testing over the local network does not have it. */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// -- the phone's storage ----------------------------------------------------

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const req = indexedDB.open("hfd-post", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("batches", { keyPath: "id" });
    req.onsuccess = () => done(req.result);
    req.onerror = () => fail(req.error);
  });
}
async function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    try {
      return await new Promise<T>((done, fail) => {
        const tx = db.transaction("batches", mode);
        const req = work(tx.objectStore("batches"));
        tx.oncomplete = () => done(req.result);
        tx.onerror = tx.onabort = () => fail(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null; // Private browsing, or a full phone: it still works while the page is open.
  }
}
export const saveBatch = (b: Batch) => store("readwrite", (s) => s.put(b));
export const forgetBatch = (id: string) => store("readwrite", (s) => s.delete(id));
export const savedBatches = async (): Promise<Batch[]> => {
  const all = (await store<Batch[]>("readonly", (s) => s.getAll())) ?? [];
  return all.sort((a, b) => b.createdAt - a.createdAt);
};

// -- making photos smaller --------------------------------------------------

/** Reads a photo the way the phone shows it, upright. HEIC works where the phone itself can read it. */
async function draw(file: Blob): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    canvas.width = canvas.height = 0; // iPhones keep canvas memory until it is given back
    return blob;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Redrawing also leaves the location behind; the site removes it again anyway. */
export async function shrink(file: File): Promise<Blob | string> {
  const small = await draw(file);
  if (small) return small;
  // This phone cannot read it (HEIC on some Android phones). The site can.
  const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (!heic) return "這個檔案不是照片，或已損壞。";
  return file.size <= MAX_BYTES ? new Blob([file], { type: "image/heic" }) : "這張照片太大，請改用 LINE 傳。";
}

// -- sending ----------------------------------------------------------------

export class SignedOut extends Error {}

type Listener = (batch: Batch) => void;

/** Sends one batch, two photos at a time, and keeps trying while the page is open. */
export class Uploader {
  private running = false;
  private stopped = false;
  private wake: (() => void) | null = null;

  constructor(
    public batch: Batch,
    private readonly changed: Listener,
    private readonly signedOut: () => void,
  ) {
    for (const p of batch.photos) if (p.state === "sending") p.state = "waiting";
    addEventListener("online", this.nudge);
  }
  stop() {
    this.stopped = true;
    removeEventListener("online", this.nudge);
    this.nudge();
  }
  private nudge = () => this.wake?.();
  private update() {
    this.batch = { ...this.batch, photos: [...this.batch.photos] };
    void saveBatch(this.batch);
    if (!this.stopped) this.changed(this.batch);
  }

  async add(files: File[]) {
    const from = Math.max(-1, ...this.batch.photos.map((p) => p.index)) + 1;
    const fresh = files.map((file, i): LocalPhoto & { file: File } => ({ id: newId(), index: from + i, addedAt: Date.now(), blob: null, state: "waiting", file }));
    this.batch.photos.push(...fresh.map(({ file: _file, ...p }) => (void _file, p)));
    this.update();
    // One at a time: a dozen full-size photos at once is more than an older phone can hold.
    for (const { id, file } of fresh) {
      const photo = this.batch.photos.find((p) => p.id === id);
      if (!photo || this.stopped) continue;
      const small = await shrink(file);
      if (typeof small === "string") Object.assign(photo, { state: "failed", message: small });
      else photo.blob = small;
      this.update();
      void this.run();
    }
  }
  retry(id: string) {
    const photo = this.batch.photos.find((p) => p.id === id);
    if (photo?.blob) {
      Object.assign(photo, { state: "waiting", message: undefined });
      this.update();
      void this.run();
    }
  }
  remove(id: string) {
    this.batch.photos = this.batch.photos.filter((p) => p.id !== id);
    this.update();
  }
  note(text: string) {
    this.batch.text = text;
    void saveBatch(this.batch);
  }

  async run() {
    if (this.running) return;
    this.running = true;
    let wait = 1000;
    try {
      while (!this.stopped) {
        const next = this.batch.photos.filter((p) => p.state === "waiting" && p.blob).slice(0, this.batch.draftId ? AT_ONCE : 1);
        if (!next.length) return;
        const results = await Promise.all(next.map((p) => this.send(p)));
        if (results.includes("later")) {
          await new Promise<void>((done) => {
            this.wake = done;
            setTimeout(done, wait);
          });
          this.wake = null;
          wait = Math.min(wait * 2, 15_000);
        } else wait = 1000;
      }
    } finally {
      this.running = false;
    }
  }
  private async send(photo: LocalPhoto): Promise<"ok" | "later"> {
    photo.state = "sending";
    this.update();
    const { id: batch, type, day, draftId } = this.batch;
    const q = new URLSearchParams({ type, batch, day, photo: photo.id, index: String(photo.index), at: String(this.batch.createdAt), ...(draftId ? { id: draftId } : {}) });
    try {
      const res = await fetch(`/api/post/photo?${q}`, { method: "POST", headers: { "content-type": photo.blob!.type || "image/jpeg" }, body: photo.blob, signal: AbortSignal.timeout(60_000) });
      const body = (await res.json().catch(() => null)) as { id?: string; photoId?: string; message?: string } | null;
      if (res.ok && body?.id) {
        this.batch.draftId = body.id;
        Object.assign(photo, { state: "done", photoId: body.photoId, message: undefined });
        this.update();
        return "ok";
      }
      if (res.status === 401) {
        photo.state = "waiting";
        this.stop();
        this.signedOut();
        return "later";
      }
      if (res.status === 409 || res.status === 422 || res.status === 413 || res.status === 404) {
        Object.assign(photo, { state: "failed", message: body?.message ?? "這張照片傳不上去。" });
        this.update();
        return "ok";
      }
    } catch {
      // No signal. Wait and try again.
    }
    photo.state = "waiting";
    this.update();
    return "later";
  }
}
