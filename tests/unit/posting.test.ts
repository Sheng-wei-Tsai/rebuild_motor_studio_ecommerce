// The pieces around LINE and Instagram: reading a bike from one sentence, the
// shared folder, phone sign-in, and what happens to a photo on the way in.

import { createVerify, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { driveConfig, driveSource } from "@/lib/import/drive";
import { groupFiles, importNews, runImport } from "@/lib/import/run";
import type { AlbumFile, AlbumSource } from "@/lib/import/types";
import { readNoteFields } from "@/lib/journal/note-fields";
import { inOwnerOrder, preparePhoto } from "@/lib/journal/photo";
import { getDraft, listDraftsForAdmin, resetMemoryJournalStore } from "@/lib/journal/store";
import { createLoginLink, deviceCookie, listDevices, MAX_MISSES, readDevice, redeemLogin, revokeDevice } from "@/lib/post/devices";
import { publishJournal } from "@/lib/post/publish";
import { parseCorrection, parseVehicle, vehicleKind } from "@/lib/vehicles/parse";
import { catalogMatch, cleanFacts, listVehicles } from "@/lib/vehicles/store";
import { exifApp1, GPS_MARKER, jpegWithMetadata } from "../fixtures/images";

beforeEach(() => {
  resetMemoryJournalStore();
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "x");
  vi.stubEnv("LINE_OWNER_USER_IDS", "Uowner");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://haofada.test");
});
afterEach(() => vi.unstubAllEnvs());

const nothing = { year: null, mileageKm: null, priceTwd: null };

describe("one sentence about a bike", () => {
  it.each([
    ["二手車 勁戰 125 2019 23000公里 45000", { name: "勁戰 125", brand: "山葉", displacementCc: 125, year: 2019, mileageKm: 23000, priceTwd: 45000 }],
    ["二手車勁戰125 民國108年 里程 2.3萬 售價四萬五", { year: 2019, mileageKm: 23000, priceTwd: 45000 }],
    ["二手 迪爵 125, 2020年, 跑 12,500 km, NT$38,000 白色", { name: "迪爵 125", year: 2020, mileageKm: 12500, priceTwd: 38000, color: "白色" }],
    ["二手車 GTS300 2021", { ...nothing, name: "GTS300", year: 2021, displacementCc: null }],
    ["二手車 勁戰", { ...nothing, name: "勁戰", displacementCc: null }],
  ])("%s", (said, facts) => expect(parseVehicle(said, "used")).toMatchObject(facts));

  it("new bike: a lone large number is the price", () => {
    expect(parseVehicle("新車 JET SL 158 黑 98000", "new")).toMatchObject({ name: "JET SL 158", color: "黑", priceTwd: 98000, unresolved: [] });
  });
  it("never decides which of two numbers is the price", () => {
    expect(parseVehicle("二手車 勁戰 125 23000 45000", "used")).toMatchObject({ ...nothing, unresolved: ["23000", "45000"] });
    expect(parseVehicle("二手車 勁戰 125 45000", "used")).toMatchObject({ ...nothing, unresolved: ["45000"] });
  });
  it("leaves out plates and phone numbers", () => {
    const v = parseVehicle("二手車 勁戰 125 ABC-1234 備註 車主電話 0912-345-678", "used");
    expect(JSON.stringify(v)).not.toMatch(/ABC-1234|0912/);
    expect(parseVehicle("二手車 MT-07 2020", "used").name).toBe("MT-07");
  });
  it("does not mistake repair talk for a new bike", () => {
    for (const s of ["新車保養 JET SL", "新車定保", "換機油 勁戰"]) expect(vehicleKind(s)).toBeNull();
    expect(vehicleKind("新車 JET SL")).toBe("new");
  });
  it("corrections change only what they name", () => {
    expect(parseCorrection("價格 42000，里程 21000")).toEqual({ patch: { priceTwd: 42000, mileageKm: 21000 }, problems: [] });
    expect(parseCorrection("價格 再議")).toEqual({ patch: { priceTwd: null }, problems: [] });
    expect(parseCorrection("價格 便宜")).toEqual({ patch: {}, problems: ["價格 便宜"] });
    expect(parseCorrection("換機油")).toBeNull();
    expect(() => cleanFacts({ priceTwd: 12 })).toThrow("價格");
  });
});

it("genuine parts and the manual come only from labelled lines", () => {
  expect(readNoteFields("換機油，用原廠零件")).toMatchObject({ genuineParts: [], manualRef: null, text: "換機油，用原廠零件" });
  expect(readNoteFields("換機油。原廠零件：皮帶 5TL-E7641-00、普利珠\n依手冊：勁戰手冊 https://example.com/m.pdf")).toEqual({
    text: "換機油。", genuineParts: [{ name: "皮帶", partNo: "5TL-E7641-00" }, { name: "普利珠" }], manualRef: { title: "勁戰手冊", url: "https://example.com/m.pdf" },
  });
});

describe("a photo on its way in", () => {
  it("turns an iPhone HEIC into a clean WebP", async () => {
    const out = await preparePhoto({ data: readFileSync("tests/fixtures/phone.heic"), mimeType: "image/heic" });
    expect(out).toMatchObject({ mimeType: "image/webp", width: 320, height: 240 });
    const { data } = await sharp(out.buffer).raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => [...data.subarray((y * 320 + x) * 3, (y * 320 + x) * 3 + 3)];
    expect(at(60, 50)[0]).toBeGreaterThan(180); // the red box is where it was, and red
    expect(at(60, 50)[1]).toBeLessThan(80);
  });
  it("refuses a broken HEIC instead of keeping it", async () => {
    await expect(preparePhoto({ data: readFileSync("tests/fixtures/phone.heic").subarray(0, 900), mimeType: "image/heic" })).rejects.toThrow("無法轉換");
  });
  it("removes the location and stores a sideways photo upright", async () => {
    const flat = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#888" } }).jpeg().toBuffer();
    const out = await preparePhoto({ data: jpegWithMetadata(flat, 6), mimeType: "image/jpeg" });
    expect(out.buffer.includes(Buffer.from(GPS_MARKER))).toBe(false);
    expect(out.buffer.includes(exifApp1().subarray(4, 10))).toBe(false);
    expect([out.width, out.height]).toEqual([1024, 2048]);
  });
  it("orders by what the owner picked, and lets a chosen cover win", () => {
    const p = (id: string, x: object) => ({ id, sortOrder: 0, createdAt: "2026-12-24T00:00:00Z", ...x });
    const list = [p("c", { setId: "a", setIndex: 3, sentAt: 100 }), p("late", { sentAt: 500 }), p("a", { setId: "a", setIndex: 1, sentAt: 102 }), p("cover", { sortOrder: -1, sentAt: 900 })];
    expect(inOwnerOrder(list).map((x) => x.id)).toEqual(["cover", "a", "c", "late"]);
  });
});

describe("signing a phone in", () => {
  const as = (key: string) => new Request("http://x", { headers: { cookie: deviceCookie(key).split(";")[0] } });

  it("a link works once, and a code works once", async () => {
    const a = await createLoginLink();
    const both = await Promise.all([redeemLogin(a.token, "iPhone"), redeemLogin(a.token, "another")]);
    expect(both.filter(Boolean)).toHaveLength(1);
    expect(await redeemLogin(a.code, "x")).toBeNull();
    const b = await createLoginLink();
    expect(await redeemLogin(b.code, "Android")).toMatch(/^[\w-]{43}$/);
  });
  it("a phone can be switched off without touching the others", async () => {
    const [one, two] = [(await redeemLogin((await createLoginLink()).token, "one"))!, (await redeemLogin((await createLoginLink()).token, "two"))!];
    await revokeDevice((await listDevices()).find((d) => d.name === "one")!.id);
    expect(await readDevice(as(one))).toBeNull();
    expect((await readDevice(as(two)))!.name).toBe("two");
    expect(await readDevice(new Request("http://x"))).toBeNull();
  });
  it("too many wrong codes throw the open code away, but not the link", async () => {
    const { token, code } = await createLoginLink();
    const wrong = code === "00000000" ? "00000001" : "00000000";
    for (let i = 0; i < MAX_MISSES; i++) expect(await redeemLogin(wrong, "x")).toBeNull();
    expect(await redeemLogin(code, "x")).toBeNull();
    expect(await redeemLogin(token, "x")).toBeTruthy();
  });
  it("an old link is no use", async () => {
    const { token } = await createLoginLink();
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000 });
    expect(await redeemLogin(token, "x")).toBeNull();
    vi.useRealTimers();
  });
});

describe("the shared folder", () => {
  const T0 = Date.now() - 6 * 3_600_000;
  const file = (n: number, extra: Partial<AlbumFile> = {}): AlbumFile => ({ key: `drive:f${n}`, kind: "journal", folder: null, mimeType: "image/jpeg", size: 1000, addedAt: T0 + n * 60_000, takenAt: T0 + n * 60_000, ...extra });
  let broken: Set<string>;
  const album = (files: AlbumFile[]): AlbumSource => ({
    list: async () => files,
    download: async (f) => {
      if (broken.has(f.key)) throw new Error("network");
      const n = Number(f.key.replace(/\D/g, ""));
      return { mimeType: "image/jpeg", data: await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: n * 9, g: 50, b: 90 } } }).jpeg().toBuffer() };
    },
  });
  let pushed: string[];
  const transport = async (_: string, init: RequestInit) => (pushed.push(String(init.body)), new Response("{}"));
  const go = (files: AlbumFile[]) => runImport({ budgetMs: 20_000, source: album(files), transport });
  const drafts = async () => (await listDraftsForAdmin()).filter((d) => d.source === "album");
  beforeEach(() => {
    broken = new Set();
    pushed = [];
  });

  it("splits loose photos where there is a long pause, and keeps a folder together", () => {
    const inFolder = { id: "x", caption: "迪爵 換機油" };
    const batches = groupFiles([file(1), file(2), file(200), file(5, { folder: inFolder }), file(300, { folder: inFolder })]);
    expect(batches.map((b) => b.files.length).sort()).toEqual([1, 2, 2]);
  });

  it("makes drafts, tells the owner once, and publishes nothing", async () => {
    const files = [file(1), file(2), ...[3, 4].map((n) => file(n, { kind: "used", folder: { id: "v", caption: "勁戰 125 2019 23000公里 45000元" } }))];
    expect(await go(files)).toMatchObject({ photos: 4, drafts: 2 });
    expect((await drafts())[0]).toMatchObject({ status: "preview_ready" });
    expect((await listVehicles(["draft"]))[0]).toMatchObject({ name: "勁戰 125", priceTwd: 45000, status: "draft" });
    expect(pushed).toHaveLength(2);
    expect(importNews(await go(files))).toBe("共用資料夾沒有新照片。");
    expect(pushed).toHaveLength(2);
  });

  it("waits while photos are still being added", async () => {
    expect(await go([file(1, { addedAt: Date.now() - 60_000 })])).toMatchObject({ waiting: 1, photos: 0 });
    expect(await drafts()).toHaveLength(0);
  });

  it("two runs at once share the work", async () => {
    const files = [1, 2, 3, 4].map((n) => file(n));
    const both = await Promise.all([go(files), go(files)]);
    expect(both[0].photos + both[1].photos).toBe(4);
    expect(await drafts()).toHaveLength(1);
    expect((await drafts())[0].photos).toHaveLength(4);
  });

  it("tries a photo again after a network problem, without a second draft", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    broken.add("drive:f2");
    await go([file(1), file(2)]);
    expect(pushed).toHaveLength(0);
    broken.clear();
    vi.useFakeTimers({ now: Date.now() + 10 * 60_000, toFake: ["Date"] });
    await go([file(1), file(2)]);
    vi.useRealTimers();
    expect((await drafts()).map((d) => d.photos.length)).toEqual([2]);
    expect(pushed).toHaveLength(1);
  });

  it("puts late photos in the open draft, or in a new one once the first is public", async () => {
    const folder = { id: "x", caption: "迪爵 換機油" };
    await go([file(1, { folder })]);
    await go([file(1, { folder }), file(2, { folder })]);
    const [first] = await drafts();
    expect(first.photos).toHaveLength(2);
    await publishJournal(first.id, { confirmPrivacy: true });
    await go([1, 2, 3].map((n) => file(n, { folder })));
    expect((await getDraft(first.id))!.photos).toHaveLength(2);
    expect(await drafts()).toHaveLength(2);
  });

  it("reads Drive with a signed service-account request, and only the three named folders", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    vi.stubEnv("GOOGLE_DRIVE_FOLDER_ID", "https://drive.google.com/drive/folders/PARENT12345?usp=sharing");
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "site@shop.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_KEY", String(privateKey.export({ type: "pkcs8", format: "pem" })).replaceAll("\n", "\\n"));
    const folder = "application/vnd.google-apps.folder";
    const asked: string[] = [];
    const answer = (q: string) => {
      if (q.includes("PARENT12345")) return [{ id: "J", name: "維修日誌", mimeType: folder }, { id: "U", name: "二手車", mimeType: folder }, { id: "P", name: "私人", mimeType: folder }];
      if (q.includes("'J' in parents")) return [
        { id: "a", mimeType: "image/heif", parents: ["J"], createdTime: "2026-12-24T01:00:00Z", imageMediaMetadata: { time: "2026:12:24 08:30:00" } },
        { id: "vid", mimeType: "video/mp4", parents: ["J"] },
        { id: "S", name: "勁戰 125 45000元", mimeType: folder, parents: ["U"] },
      ];
      return [{ id: "b", mimeType: "image/jpeg", parents: ["S"], createdTime: "2026-12-24T01:00:00Z" }];
    };
    const source = driveSource(driveConfig()!, async (url, init) => {
      if (url.startsWith("https://oauth2")) {
        const [h, p, sig] = new URLSearchParams(String(init!.body)).get("assertion")!.split(".");
        expect(createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(sig, "base64url"))).toBe(true);
        expect(JSON.parse(Buffer.from(p, "base64url").toString()).scope).toBe("https://www.googleapis.com/auth/drive.readonly");
        return Response.json({ access_token: "t" });
      }
      const q = new URL(url).searchParams.get("q")!;
      asked.push(q);
      return Response.json({ files: answer(q) });
    });
    const files = await source.list();
    expect(files).toMatchObject([
      { key: "drive:a", kind: "journal", folder: null, takenAt: Date.parse("2026-12-24T00:30:00Z") },
      { key: "drive:b", kind: "used", folder: { caption: "勁戰 125 45000元" } },
    ]);
    expect(asked.join()).not.toContain("'P'");
  });
});

describe("catalogue match for new bikes", () => {
  it("knows the shop's short names but never guesses between models", () => {
    expect(catalogMatch("JET SL 158")).toBe("sym-jet-sl-158");
    expect(catalogMatch("三陽 JET SL+ 158 SUPERC")).toBe("sym-jet-sl-158");
    expect(catalogMatch("野狼 125")).not.toBeNull();
    for (const vague of ["JET SL", "JET", "KRV 180", "125", "測試車 125"]) expect(catalogMatch(vague), vague).toBeNull();
  });
});
