// What a photo costs to keep, and that no file disappears while something still
// shows it. The database half runs on a throwaway Postgres.

import { readFileSync, readdirSync } from "node:fs";
import sharp, { type Sharp } from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as jpegPhoto } from "@/app/photo/[file]/route";
import { dropPhoto } from "@/lib/journal/blobs";
import { preparePhoto } from "@/lib/journal/photo";
import { sweepPhotos } from "@/lib/journal/photo-cleanup";
import { shareImage, signedJpeg } from "@/lib/journal/photo-jpeg";
import { addPhotoToDraft, cancelDraft, getDraft, getOrCreateTodayDraft, publishDraft, removePhotoFromDraft, resetMemoryJournalStore } from "@/lib/journal/store";
import { addPhotoToVehicle, createVehicle, getVehicle, givePhotosToJournal, removeVehiclePhoto, takePhotosFromJournal } from "@/lib/vehicles/store";
import { exifApp1, GPS_MARKER, jpegWithMetadata, PLATE_MARKER, pngWithMetadata, realJpeg } from "../fixtures/images";
import { LocalPostgres, postgresBin } from "../fixtures/postgres";

const shop = readdirSync("public/cases/vespa-gts300-major-service").slice(0, 6).map((f) => readFileSync(`public/cases/vespa-gts300-major-service/${f}`));
const noisy = (width: number, height: number, quality = 90) =>
  sharp({ create: { width, height, channels: 3, background: "#000", noise: { type: "gaussian", mean: 120, sigma: 30 } } }).jpeg({ quality }).toBuffer();

/** Nothing but pixels: no EXIF, GPS, XMP, IPTC, colour profile or comment. */
async function expectClean(data: Buffer) {
  const meta = await sharp(data).metadata();
  for (const key of ["exif", "xmp", "iptc", "icc", "orientation", "comments"] as const) expect(meta[key], key).toBeUndefined();
  for (const mark of [GPS_MARKER, PLATE_MARKER, "Exif", "GPS", "http://ns.adobe.com"]) expect(data.includes(Buffer.from(mark, "latin1")), mark).toBe(false);
}

describe("one photo on its way in", () => {
  it("keeps the shop's photos as WebP, a good part smaller", async () => {
    let before = 0, after = 0;
    for (const data of shop) {
      const out = await preparePhoto({ data, mimeType: "image/jpeg" });
      expect(out.buffer.length).toBeLessThanOrEqual(data.length);
      before += data.length;
      after += out.buffer.length;
    }
    expect(after / before).toBeLessThan(0.8);
  });

  it("removes GPS and captions from every kind of file, and proves it on the result", async () => {
    for (const [data, mimeType] of [[jpegWithMetadata(), "image/jpeg"], [jpegWithMetadata(realJpeg(), 1), "image/jpeg"], [pngWithMetadata(1200, 900), "image/png"], [readFileSync("tests/fixtures/phone.heic"), "image/heic"]] as const) {
      const out = await preparePhoto({ data, mimeType });
      expect(out.mimeType).toBe("image/webp");
      await expectClean(out.buffer);
    }
  });

  it("turns all eight ways of holding the phone upright", async () => {
    // Red in the top left corner of the picture as it should be seen.
    const seen = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#224488" } })
      .composite([{ input: { create: { width: 100, height: 60, channels: 3, background: "#ff0000" } }, left: 0, top: 0 }]).png().toBuffer();
    const undo: Record<number, (s: Sharp) => Sharp> = {
      1: (s) => s, 2: (s) => s.flop(), 3: (s) => s.rotate(180), 4: (s) => s.flip(),
      6: (s) => s.rotate(270), 8: (s) => s.rotate(90),
    };
    for (const [orientation, back] of Object.entries(undo)) {
      const held = await back(sharp(seen)).jpeg({ quality: 95 }).toBuffer();
      const out = await preparePhoto({ data: jpegWithMetadata(held, Number(orientation)), mimeType: "image/jpeg" });
      expect([out.width, out.height], orientation).toEqual([400, 200]);
      const { data } = await sharp(out.buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      expect(data[(20 * 400 + 20) * 3], orientation).toBeGreaterThan(200);
      expect(data[(180 * 400 + 380) * 3], orientation).toBeLessThan(90);
    }
  });

  it("brings a large photo down to 2048 px and never enlarges a small one", async () => {
    expect(await preparePhoto({ data: await noisy(4032, 3024, 80), mimeType: "image/jpeg" })).toMatchObject({ width: 2048, height: 1536, mimeType: "image/webp" });
    expect(await preparePhoto({ data: shop[0], mimeType: "image/jpeg" })).toMatchObject({ width: 800, height: 600 });
  }, 20_000);

  it("never stores more than it was given", async () => {
    // Already squeezed as far as it goes, in every position and above the size limit too.
    for (const [width, height] of [[640, 480], [2600, 1300]])
      for (const orientation of [1, 6]) {
        const data = await noisy(width, height, 5);
        const out = await preparePhoto({ data: jpegWithMetadata(data, orientation), mimeType: "image/jpeg" });
        expect(out.buffer.length, `${width} ${orientation}`).toBeLessThanOrEqual(data.length + 40);
        const upright = orientation === 1 ? width > height : width < height;
        expect(out.width! > out.height!).toBe(upright);
      }
  }, 20_000);

  it("keeps the colours of an iPhone photo with its own colour profile", async () => {
    const p3 = await sharp({ create: { width: 300, height: 300, channels: 3, background: { r: 200, g: 60, b: 50 } } }).withIccProfile("p3").jpeg({ quality: 95 }).toBuffer();
    const out = await preparePhoto({ data: p3, mimeType: "image/jpeg" });
    const [r, g, b] = await sharp(out.buffer).removeAlpha().raw().toBuffer();
    expect(Math.abs(r - 200) + Math.abs(g - 60) + Math.abs(b - 50)).toBeLessThan(20);
  });

  it("recognises the same picture whatever the encoder does with it", async () => {
    const [a, b] = await Promise.all([1, 2].map(() => preparePhoto({ data: jpegWithMetadata(shop[1], 1), mimeType: "image/jpeg" })));
    expect(a.sha256).toBe(b.sha256);
    // Rows from before this change hold the hash of the cleaned file, so they still match.
    const { createHash } = await import("node:crypto");
    const { stripExifMetadata } = await import("@/lib/journal/exif");
    expect(a.sha256).toBe(createHash("sha256").update(stripExifMetadata(shop[1], "image/jpeg").buffer).digest("hex"));
  });
});

const env = () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("LINE_CHANNEL_SECRET", "fixture-channel");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://haofada.test");
};
const draft = (ownerRef = "test") => getOrCreateTodayDraft({ source: "admin", ownerRef });
const ask = (url: string) => {
  const at = new URL(url, "https://haofada.test");
  return jpegPhoto(new Request(at), { params: Promise.resolve({ file: at.pathname.split("/").at(-1)! }) });
};

describe("JPEG for LINE cards and shared links", () => {
  beforeEach(() => {
    resetMemoryJournalStore();
    vi.stubEnv("SUPABASE_URL", "");
    env();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("shows a draft only to whoever holds the card's address, and everyone once it is public", async () => {
    const { draft: d, photo } = await addPhotoToDraft((await draft()).id, { data: await noisy(1600, 1200), mimeType: "image/jpeg" });
    const card = signedJpeg(photo);
    const share = shareImage(photo);
    expect((await ask(share.url)).status).toBe(404);
    expect((await ask(`${share.url}?k=${"A".repeat(22)}`)).status).toBe(404);
    const res = await ask(card);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("private");
    const body = Buffer.from(await res.arrayBuffer());
    // LINE: JPEG or PNG, at most 1024 px.
    expect(await sharp(body).metadata()).toMatchObject({ format: "jpeg", width: 1024, height: 768 });
    await expectClean(body);
    await publishDraft(d.id, { confirmPrivacy: true });
    const open = await ask(share.url);
    expect(open.status).toBe(200);
    expect(share).toMatchObject({ width: 1024, height: 768 });
    expect((await ask("/photo/jp_00000000000000000000000000000000.jpg")).status).toBe(404);
    expect((await ask("/photo/..%2f..%2fetc.jpg")).status).toBe(404);
  });

  it("leaves pictures that are part of the site alone", () => {
    const seed = { id: "jd_seed_x_p1", publicUrl: "/cases/a/1.jpg", width: 800, height: 600 };
    expect(signedJpeg(seed)).toBe("/cases/a/1.jpg");
    expect(shareImage(seed)).toEqual({ url: "/cases/a/1.jpg", width: 800, height: 600 });
  });
});

const bin = postgresBin();
describe.skipIf(!bin)("files shared between photos, on Postgres", () => {
  const pg = new LocalPostgres(bin!);
  const picture = { data: shop[2], mimeType: "image/jpeg" };
  const journal = async (ownerRef: string) => (await addPhotoToDraft((await draft(ownerRef)).id, picture)).draft;
  const bike = async () => addPhotoToVehicle((await createVehicle({ kind: "used", source: "admin", ownerRef: "test", text: "勁戰 125" })).id, picture);

  beforeAll(() => pg.start(["002_line_and_journal.sql", "006_posting_and_vehicles.sql"]), 60_000);
  afterAll(() => pg.stop());
  beforeEach(async () => {
    await pg.sql("truncate public.journal_drafts, public.journal_photos, public.vehicles, public.vehicle_photos cascade");
    pg.files.clear();
    vi.stubGlobal("fetch", pg.fetch);
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:9");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fixture");
    env();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const file = (path: string) => pg.files.get(`journal-photos/${path}`);

  it("keeps one file for the same picture in two places, until the last one lets go", async () => {
    const a = await journal("a");
    const { vehicle: v } = await bike();
    expect(pg.files.size).toBe(1);
    const path = a.photos[0].storagePath;
    expect(v.photos[0]).toMatchObject({ storagePath: path, publicUrl: a.photos[0].publicUrl, mimeType: "image/webp", width: a.photos[0].width });
    expect(v.photos[0].id).not.toBe(a.photos[0].id);
    await removePhotoFromDraft(a.id, a.photos[0].id);
    expect(file(path)).toBeTruthy();
    await removeVehiclePhoto(v.id, v.photos[0].id);
    expect(pg.files.size).toBe(0);
  }, 20_000);

  it("the same picture twice in one place is dropped without touching the file", async () => {
    const a = await journal("a");
    const again = await addPhotoToDraft(a.id, picture);
    expect(again.added).toBe(false);
    expect(again.draft.photos).toHaveLength(1);
    expect(file(a.photos[0].storagePath)).toBeTruthy();
  }, 20_000);

  it("survives one place letting go while another takes the picture over", async () => {
    for (let i = 0; i < 6; i++) {
      const a = await journal(`r${i}`);
      const [{ vehicle: v }] = await Promise.all([bike(), removePhotoFromDraft(a.id, a.photos[0].id)]);
      const [photo] = (await getVehicle(v.id))!.photos;
      expect(file(photo.storagePath), `round ${i}`).toBeTruthy();
      await removeVehiclePhoto(v.id, photo.id);
      expect(pg.files.size, `round ${i}`).toBe(0);
    }
  }, 60_000);

  it("moves a photo between a repair and a bike with its file", async () => {
    const a = await journal("a");
    const v = await createVehicle({ kind: "used", source: "admin", ownerRef: "test", text: "勁戰 125" });
    expect(await takePhotosFromJournal(v.id, a.id, [a.photos[0].id])).toBe(1);
    expect((await getDraft(a.id))!.photos).toHaveLength(0);
    expect(file((await getVehicle(v.id))!.photos[0].storagePath)).toBeTruthy();
    expect(await givePhotosToJournal(v.id, a.id)).toBe(1);
    const [back] = (await getDraft(a.id))!.photos;
    expect(file(back.storagePath)).toBeTruthy();
    // Where the picture already is, the moved one simply goes.
    const w = (await bike()).vehicle;
    expect(await givePhotosToJournal(w.id, a.id)).toBe(0);
    expect((await getDraft(a.id))!.photos).toHaveLength(1);
    expect(file(back.storagePath)).toBeTruthy();
  }, 20_000);

  it("does not delete when it cannot ask whether the file is in use", async () => {
    const a = await journal("a");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (String(url).includes("/rest/") ? new Response("{}", { status: 500 }) : pg.fetch(url, init)));
    await dropPhoto("jp_x", a.photos[0].storagePath);
    expect(pg.files.size).toBe(1);
  });

  describe("cleaning up", () => {
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
    const orphan = `jd_gone/jp_${"a".repeat(32)}.webp`;
    const put = (path: string, at = old) => {
      pg.files.set(`journal-photos/${path}`, Buffer.from("x"));
      pg.fileDates.set(`journal-photos/${path}`, at);
    };

    it("only reports, until told to delete", async () => {
      const a = await journal("a");
      pg.fileDates.set(`journal-photos/${a.photos[0].storagePath}`, old);
      put(orphan);
      const plan = await sweepPhotos({ days: 30 });
      expect(plan).toMatchObject({ files: 2, inUse: 1, orphans: [orphan], deleted: 0 });
      expect(pg.files.size).toBe(2);
      expect(await sweepPhotos({ days: 30, remove: true })).toMatchObject({ deleted: 1 });
      expect([...pg.files.keys()]).toEqual([`journal-photos/${a.photos[0].storagePath}`]);
    }, 20_000);

    it("leaves new files, unknown files and photos of cancelled drafts", async () => {
      const a = await journal("a");
      await cancelDraft(a.id);
      pg.fileDates.set(`journal-photos/${a.photos[0].storagePath}`, old);
      put(`vehicles/u-1/jp_${"b".repeat(32)}.jpg`, new Date().toISOString());
      put("someone-elses/notes.webp");
      const plan = await sweepPhotos({ days: 30, remove: true });
      expect(plan).toMatchObject({ orphans: [], deleted: 0, tooNew: 1, unknown: ["someone-elses/notes.webp"] });
      expect(pg.files.size).toBe(3);
    }, 20_000);

    it("refuses a short age, and stops when the database does not answer", async () => {
      put(orphan);
      await expect(sweepPhotos({ days: 3, remove: true })).rejects.toThrow(/7/);
      vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (String(url).includes("/rest/") ? new Response("{}", { status: 500 }) : pg.fetch(url, init)));
      await expect(sweepPhotos({ days: 30, remove: true })).rejects.toThrow();
      expect(pg.files.size).toBe(1);
    });

    it("looks again right before deleting", async () => {
      put(orphan);
      let asked = 0;
      vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
        const res = await pg.fetch(url, init);
        // Someone starts using the file after the first look.
        if (String(url).includes("/rest/v1/vehicle_photos") && ++asked === 1) {
          const { id } = await createVehicle({ kind: "used", source: "admin", ownerRef: "test", text: "勁戰 125" });
          await pg.sql(`insert into public.vehicle_photos (id, vehicle_id, storage_path, public_url) values ('jp_late', '${id}', '${orphan}', 'x')`);
        }
        return res;
      });
      expect(await sweepPhotos({ days: 30, remove: true })).toMatchObject({ deleted: 0 });
      expect(pg.files.size).toBe(1);
    }, 20_000);
  });
});

it("the EXIF fixture really carries a location, or the tests above prove nothing", async () => {
  expect((await sharp(jpegWithMetadata()).metadata()).exif?.includes(Buffer.from(GPS_MARKER))).toBe(true);
  expect(exifApp1().includes(Buffer.from(GPS_MARKER))).toBe(true);
});
