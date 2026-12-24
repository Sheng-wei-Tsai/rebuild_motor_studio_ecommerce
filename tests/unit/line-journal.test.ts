import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDeterministicCopy, generateJournalCopy } from "@/lib/journal/copywriter";
import { ImagePrivacyError, stripExifMetadata } from "@/lib/journal/exif";
import { handleShortcutUpload } from "@/lib/journal/shortcut";
import {
  getDraft,
  getLineBinding,
  getPublishedPostBySlug,
  listDraftsForAdmin,
  listPublishedPosts,
  resetMemoryJournalStore,
} from "@/lib/journal/store";
import { buildDraftPreviewFlex, verifyLineSignature } from "@/lib/line/client";
import { handleLineWebhook } from "@/lib/line/webhook";
import {
  GPS_MARKER,
  PLATE_MARKER,
  jpegMarkers,
  jpegWithMetadata,
  pngChunkTypes,
  pngWithMetadata,
  realJpeg,
  webpWithMetadata,
} from "../fixtures/images";

const CHANNEL_KEY = `fixture-channel-${randomBytes(8).toString("hex")}`;
const ACCESS_KEY = `fixture-access-${randomBytes(8).toString("hex")}`;
const SHORTCUT_KEY = `fixture-shortcut-${randomBytes(8).toString("hex")}`;
const OWNER = `U${"1".repeat(32)}`;
const RIDER = `U${"9".repeat(32)}`;

function sign(body: string, key = CHANNEL_KEY) {
  return createHmac("sha256", key).update(body).digest("base64");
}

type Call = { url: string; body: unknown };

/** Each message is a different picture, as it is in real life; a repeated picture is dropped. */
const pictureFor = (url: string) => jpegWithMetadata(url.includes("/302/") ? readFileSync("public/cases/valve-replacement/02.jpg") : realJpeg());

function mockTransport(image?: Buffer) {
  const calls: Call[] = [];
  const transport = vi.fn(async (url: string, init: RequestInit) => {
    if (url.includes("/content")) {
      return new Response(new Uint8Array(image ?? pictureFor(url)), { status: 200, headers: { "content-type": "image/jpeg" } });
    }
    calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
    return new Response("{}", { status: 200 });
  });
  const replies = () =>
    calls
      .filter((c) => c.url.endsWith("/message/reply"))
      .map((c) => (c.body as { messages: Record<string, unknown>[] }).messages);
  return { transport, calls, replies };
}

let seq = 0;
function event(partial: Record<string, unknown>) {
  seq++;
  return {
    webhookEventId: `01HTEST${String(seq).padStart(6, "0")}`,
    replyToken: `reply-${seq}`,
    timestamp: Date.now(),
    mode: "active",
    deliveryContext: { isRedelivery: false },
    ...partial,
  };
}

function webhookRequest(events: unknown[], signature?: string | null) {
  const body = JSON.stringify({ destination: "Ubot", events });
  const headers: Record<string, string> = { "content-type": "application/json" };
  const sig = signature === undefined ? sign(body) : signature;
  if (sig !== null) headers["x-line-signature"] = sig;
  return new Request("http://localhost/api/line/webhook", { method: "POST", headers, body });
}

beforeEach(() => {
  resetMemoryJournalStore();
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("LINE_CHANNEL_SECRET", CHANNEL_KEY);
  vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", ACCESS_KEY);
  vi.stubEnv("LINE_OWNER_USER_IDS", ` ${OWNER} , Uanotherowner00000000000000000000`);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://haofada.test");
  vi.stubEnv("JOURNAL_SHORTCUT_TOKEN", SHORTCUT_KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// ---------------------------------------------------------------------------
describe("verifyLineSignature", () => {
  const body = JSON.stringify({ events: [{ type: "follow" }] });

  it("accepts a valid HMAC-SHA256 signature", () => {
    expect(verifyLineSignature(body, sign(body), CHANNEL_KEY)).toBe(true);
  });

  it("rejects tampered, empty, wrong-secret and wrong-length signatures", () => {
    expect(verifyLineSignature(`${body} `, sign(body), CHANNEL_KEY)).toBe(false);
    expect(verifyLineSignature(body, "", CHANNEL_KEY)).toBe(false);
    expect(verifyLineSignature(body, null, CHANNEL_KEY)).toBe(false);
    expect(verifyLineSignature(body, sign(body, "other-fixture-key"), CHANNEL_KEY)).toBe(false);
    expect(verifyLineSignature(body, sign(body).slice(0, 20), CHANNEL_KEY)).toBe(false);
    expect(verifyLineSignature(body, `${sign(body)}AAAA`, CHANNEL_KEY)).toBe(false);
    expect(verifyLineSignature(body, "not base64 !!", CHANNEL_KEY)).toBe(false);
    expect(verifyLineSignature(body, sign(body), "")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe("stripExifMetadata", () => {
  it("removes JPEG APP1 EXIF/GPS, XMP, IPTC, COM and trailers but keeps image segments", () => {
    const dirty = jpegWithMetadata(realJpeg(), 1);
    expect(dirty.includes(Buffer.from(GPS_MARKER))).toBe(true);
    expect(dirty.includes(Buffer.from(PLATE_MARKER))).toBe(true);

    const out = stripExifMetadata(dirty, "image/jpeg");
    expect(out.buffer.includes(Buffer.from(GPS_MARKER))).toBe(false);
    expect(out.buffer.includes(Buffer.from(PLATE_MARKER))).toBe(false);
    expect(out.buffer.includes(Buffer.from("Exif\0\0", "latin1"))).toBe(false);
    expect(out.removedSegments).toEqual(expect.arrayContaining(["APP1", "APP13", "COM", "TRAILER", "APP2"]));

    const markers = jpegMarkers(out.buffer);
    expect(markers[0]).toBe(0xd8); // SOI
    expect(markers).toContain(0xdb); // DQT
    expect(markers).toContain(0xc4); // DHT
    expect(markers.some((m) => m >= 0xc0 && m <= 0xc2)).toBe(true); // SOF
    expect(markers.at(-1)).toBe(0xda); // SOS
    expect(markers.filter((m) => m >= 0xe1 && m <= 0xef)).toEqual([]);
    expect(out.buffer.subarray(-2).equals(Buffer.from([0xff, 0xd9]))).toBe(true); // EOI

    // Entropy-coded scan data is byte-for-byte preserved.
    const original = realJpeg();
    const sos = original.indexOf(Buffer.from([0xff, 0xda]));
    expect(out.buffer.includes(original.subarray(sos, sos + 4096))).toBe(true);
    expect(out.width).toBeGreaterThan(0);
    expect(out.height).toBeGreaterThan(0);
  });

  it("keeps only the Orientation tag so portrait phone photos are not sideways", () => {
    const out = stripExifMetadata(jpegWithMetadata(realJpeg(), 6), "image/jpeg");
    expect(out.buffer.includes(Buffer.from(GPS_MARKER))).toBe(false);
    const exif = out.buffer.indexOf(Buffer.from("Exif\0\0", "latin1"));
    expect(exif).toBeGreaterThan(0);
    // Fresh block: Exif header + 26-byte TIFF with one IFD entry, no GPS pointer.
    expect(out.buffer.readUInt16BE(exif - 2)).toBe(2 + 6 + 26);
    const block = out.buffer.subarray(exif, exif + 32);
    expect(block.includes(Buffer.from([0x88, 0x25]))).toBe(false);
    expect(block.readUInt16BE(6 + 8 + 2 + 8)).toBe(6);
  });

  it("removes PNG tEXt / iTXt / eXIf chunks and keeps IHDR / IDAT / IEND", () => {
    const dirty = pngWithMetadata();
    const out = stripExifMetadata(dirty, "image/png");
    expect(pngChunkTypes(out.buffer)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(out.buffer.includes(Buffer.from(GPS_MARKER))).toBe(false);
    expect(out.buffer.includes(Buffer.from(PLATE_MARKER))).toBe(false);
    expect(out.removedSegments).toEqual(["tEXt", "iTXt", "eXIf"]);
    expect([out.width, out.height]).toEqual([64, 48]);
  });

  it("removes WebP EXIF / XMP chunks, clears VP8X flags and fixes the RIFF length", () => {
    const out = stripExifMetadata(webpWithMetadata(), "image/webp");
    expect(out.buffer.includes(Buffer.from(GPS_MARKER))).toBe(false);
    expect(out.buffer.includes(Buffer.from(PLATE_MARKER))).toBe(false);
    expect(out.buffer.readUInt32LE(4)).toBe(out.buffer.length - 8);
    expect(out.buffer[20] & 0x0c).toBe(0);
    expect([out.width, out.height]).toEqual([32, 16]);
  });

  it("rejects bad MIME types, mismatched magic bytes, empty and oversized files", () => {
    const png = pngWithMetadata();
    const expectCode = (fn: () => unknown, code: string) => {
      try {
        fn();
        throw new Error("expected failure");
      } catch (error) {
        expect(error).toBeInstanceOf(ImagePrivacyError);
        expect((error as ImagePrivacyError).code).toBe(code);
      }
    };
    expectCode(() => stripExifMetadata(png, "image/heic"), "unsupported_type");
    expectCode(() => stripExifMetadata(png, "text/html"), "unsupported_type");
    expectCode(() => stripExifMetadata(png, "image/jpeg"), "bad_magic");
    expectCode(() => stripExifMetadata(Buffer.from("<svg onload=alert(1)>"), "image/png"), "bad_magic");
    expectCode(() => stripExifMetadata(Buffer.alloc(0), "image/png"), "empty");
    const huge = Buffer.concat([png, Buffer.alloc(10 * 1024 * 1024)]);
    expectCode(() => stripExifMetadata(huge, "image/png"), "too_large");
  });
});

// ---------------------------------------------------------------------------
describe("generateJournalCopy", () => {
  it("writes Traditional Chinese Tianmu SEO copy, slug, tags and IG caption without inventing prices", async () => {
    const copy = await generateJournalCopy({
      rawNotes: "JET SL 換機油、傳動清潔，皮帶還很新，順便檢查火星塞。",
      photoCount: 4,
      batchDate: "2026-12-21",
    });
    expect(copy.bikeModel).toBe("JET SL");
    expect(copy.serviceTags).toEqual(["換機油", "傳動清潔", "皮帶", "火星塞"]);
    expect(copy.title).toContain("JET SL");
    expect(copy.title).toMatch(/天母機車行|天母/);
    expect(copy.slug).toBe("2026-12-21-jet-sl-oil-change-cvt-cleaning-belt");
    expect(copy.summary).toContain("士林");
    expect(copy.summary).toContain("4 張施工照片");
    expect(copy.bodyMarkdown).toContain("好發達車業");
    expect(copy.bodyMarkdown).toContain("天母機車行");
    expect(copy.igHashtags).toEqual(expect.arrayContaining(["#天母機車行", "#好發達車業", "#JETSL", "#換機油"]));
    const all = [copy.title, copy.summary, copy.bodyMarkdown, copy.igCaption].join("\n");
    expect(all).not.toMatch(/NT\$|\d+\s*元|來令|電瓶|輪胎/);
  });

  it("prefers specific models and redacts plates and phone numbers", () => {
    const copy = buildDeterministicCopy({
      rawNotes: "六代勁戰 大保養，車牌 ABC-1234，車主 0912-345-678",
      photoCount: 2,
      batchDate: "2026-12-20",
    });
    expect(copy.bikeModel).toBe("六代勁戰");
    expect(copy.serviceTags).toEqual(["大保養"]);
    const all = [copy.title, copy.summary, copy.bodyMarkdown, copy.igCaption].join("\n");
    expect(all).not.toContain("ABC-1234");
    expect(all).not.toContain("0912-345-678");
    expect(all).toContain("［車牌已隱藏］");
  });

  it("falls back to the deterministic writer when Gemini fails or invents prices", async () => {
    const input = { rawNotes: "迪爵 換輪胎", photoCount: 1, batchDate: "2026-12-21" };
    const fallback = buildDeterministicCopy(input);
    const broken = vi.fn(async () => new Response("nope", { status: 500 }));
    expect(await generateJournalCopy(input, { apiKey: "k", fetchImpl: broken })).toEqual(fallback);
    const pricey = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        title: "迪爵換胎只要 NT$1200",
                        summary: "s",
                        bodyMarkdown: "b",
                        igCaption: "c",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        ),
    );
    expect(await generateJournalCopy(input, { apiKey: "k", fetchImpl: pricey })).toEqual(fallback);
    const good = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        title: "天母迪爵換輪胎紀錄",
                        summary: "士林天母好發達車業為迪爵更換輪胎。",
                        bodyMarkdown: "## 施工紀錄\n\n迪爵換輪胎。",
                        igCaption: "迪爵換輪胎",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        ),
    );
    const enhanced = await generateJournalCopy(input, { apiKey: "k", fetchImpl: good });
    expect(enhanced.title).toBe("天母迪爵換輪胎紀錄");
    expect(enhanced.slug).toBe(fallback.slug);
    expect(enhanced.serviceTags).toEqual(fallback.serviceTags);
  });
});

// ---------------------------------------------------------------------------
describe("LINE webhook", () => {
  it("returns 503 without a channel secret and 401 for missing / invalid signatures", async () => {
    const { transport } = mockTransport();
    expect((await handleLineWebhook(webhookRequest([]), { transport })).status).toBe(200);
    expect((await handleLineWebhook(webhookRequest([], null), { transport })).status).toBe(401);
    expect((await handleLineWebhook(webhookRequest([], "AAAA"), { transport })).status).toBe(401);
    expect((await handleLineWebhook(webhookRequest([], sign("other")), { transport })).status).toBe(401);
    vi.stubEnv("LINE_CHANNEL_SECRET", "");
    expect((await handleLineWebhook(webhookRequest([]), { transport })).status).toBe(503);
    expect(transport).not.toHaveBeenCalled();
  });

  it("records follow with reminders off, answers 我的ID, and disables opt-ins on unfollow", async () => {
    const { transport, replies } = mockTransport();
    const follow = event({ type: "follow", source: { type: "user", userId: RIDER } });
    await handleLineWebhook(webhookRequest([follow]), { transport });
    const binding = await getLineBinding(RIDER);
    expect(binding).toMatchObject({ serviceReminderOptIn: false, promoOptIn: false, unfollowedAt: null });
    expect(JSON.stringify(replies()[0])).toContain("/journal");

    const myId = event({ type: "message", source: { type: "user", userId: RIDER }, message: { id: "1", type: "text", text: "我的ID" } });
    await handleLineWebhook(webhookRequest([myId]), { transport });
    const text = JSON.stringify(replies()[1]);
    expect(text).toContain(RIDER);
    expect(text).not.toContain(OWNER);

    await handleLineWebhook(webhookRequest([event({ type: "unfollow", source: { type: "user", userId: RIDER } })]), { transport });
    expect((await getLineBinding(RIDER))?.unfollowedAt).toBeTruthy();
  });

  it("no longer offers bay waiting times in its own wording", async () => {
    const { transport, replies } = mockTransport();
    const rider = { type: "user", userId: RIDER };
    await handleLineWebhook(
      webhookRequest([
        event({ type: "follow", source: rider }),
        event({ type: "message", source: rider, message: { id: "210", type: "text", text: "你好" } }),
      ]),
      { transport },
    );
    expect(replies()).toHaveLength(2);
    for (const [message] of replies()) {
      expect(String(message.text)).toContain("預約進廠");
      expect(String(message.text)).not.toContain("候時");
    }
  });

  it("deduplicates replayed webhookEventIds", async () => {
    const { transport, replies } = mockTransport();
    const e = event({ type: "message", source: { type: "user", userId: OWNER }, message: { id: "100", type: "image" } });
    const first = await (await handleLineWebhook(webhookRequest([e]), { transport })).json();
    const again = await (await handleLineWebhook(webhookRequest([e]), { transport })).json();
    expect(first).toMatchObject({ processed: 1, duplicates: 0 });
    expect(again).toMatchObject({ processed: 0, duplicates: 1 });
    expect(replies()).toHaveLength(1);
    const drafts = (await listDraftsForAdmin()).filter((d) => d.source === "line");
    expect(drafts).toHaveLength(1);
    expect(drafts[0].photos).toHaveLength(1);
  });

  it("never runs owner commands for riders", async () => {
    const { transport, replies } = mockTransport();
    const rider = { type: "user", userId: RIDER };
    await handleLineWebhook(
      webhookRequest([
        event({ type: "message", source: rider, message: { id: "200", type: "image" } }),
        event({ type: "message", source: rider, message: { id: "201", type: "text", text: "預覽" } }),
        event({ type: "message", source: rider, message: { id: "202", type: "text", text: "發布" } }),
        event({ type: "postback", source: rider, postback: { data: "action=publish_web&draftId=jd_seed_valve" } }),
      ]),
      { transport },
    );
    expect(transport.mock.calls.some(([url]) => String(url).includes("/content"))).toBe(false);
    expect((await listDraftsForAdmin()).filter((d) => d.source === "line")).toHaveLength(0);
    const all = replies().map((m) => JSON.stringify(m));
    expect(all[0]).toContain("預約進廠");
    expect(all[3]).toContain("僅限店家");
  });

  it("owner: image -> note -> Flex preview -> postback publish -> public post", async () => {
    const { transport, replies } = mockTransport();
    const owner = { type: "user", userId: OWNER };
    await handleLineWebhook(
      webhookRequest([
        event({ type: "message", source: owner, message: { id: "301", type: "image", imageSet: { id: "s", index: 1, total: 2 } } }),
        event({ type: "message", source: owner, message: { id: "302", type: "image", imageSet: { id: "s", index: 2, total: 2 } } }),
      ]),
      { transport },
    );
    // Only the last image of a set gets a reply.
    expect(replies()).toHaveLength(1);
    expect(JSON.stringify(replies()[0])).toContain("已收第 2 張（已清除 GPS 定位）");

    await handleLineWebhook(
      webhookRequest([
        event({ type: "message", source: owner, message: { id: "303", type: "text", text: "迪爵 換機油 煞車來令片更換" } }),
      ]),
      { transport },
    );
    const flex = replies()[1].find((m) => m.type === "flex") as { contents: Record<string, unknown>; altText: string };
    expect(flex).toBeTruthy();
    const flexJson = JSON.stringify(flex);
    expect(flexJson).toContain("⚠️ 發布前請確認照片未露出客人車牌與人臉");
    expect(flexJson).toContain("LINE 傳圖");
    expect(flexJson).toContain("2 張");
    const footer = (flex.contents.footer as { contents: { action: { type: string; data?: string } }[] }).contents;
    const postbacks = footer.filter((b) => b.action.type === "postback").map((b) => b.action.data!);
    expect(postbacks.map((d) => new URLSearchParams(d).get("action"))).toEqual([
      "publish_web",
      "regenerate",
      "cancel",
    ]);
    const draftId = new URLSearchParams(postbacks[0]).get("draftId")!;
    const draft = await getDraft(draftId);
    expect(draft?.status).toBe("preview_ready");
    expect(draft?.bikeModel).toBe("迪爵");
    expect(draft?.photos.every((p) => p.exifStripped)).toBe(true);
    // Preview is NOT public.
    expect(await getPublishedPostBySlug(draft!.slug!)).toBeNull();
    expect((await listPublishedPosts()).some((p) => p.id === draftId)).toBe(false);

    await handleLineWebhook(
      webhookRequest([event({ type: "postback", source: owner, postback: { data: postbacks[0] } })]),
      { transport },
    );
    const live = await getPublishedPostBySlug(draft!.slug!);
    expect(live?.status).toBe("published");
    // Instagram is not connected, so there was no button for it and nothing waits for it.
    expect(live?.igStatus).toBe("not_configured");
    expect(live?.plateChecked).toBe(true);
    expect((await listPublishedPosts())[0].id).toBe(draftId);
    expect(JSON.stringify(replies()[2])).toContain(`https://haofada.test/journal/${draft!.slug}`);

    // Idempotent re-tap.
    await handleLineWebhook(
      webhookRequest([event({ type: "postback", source: owner, postback: { data: postbacks[0] } })]),
      { transport },
    );
    expect((await listPublishedPosts()).filter((p) => p.id === draftId)).toHaveLength(1);
  });

  it("owner text commands: 預覽 / 取消, and cancelled drafts stay private", async () => {
    const { transport, replies } = mockTransport();
    const owner = { type: "user", userId: OWNER };
    const send = (text: string) =>
      handleLineWebhook(
        webhookRequest([event({ type: "message", source: owner, message: { id: String(seq), type: "text", text } })]),
        { transport },
      );
    await send("預覽");
    expect(JSON.stringify(replies()[0])).toContain("目前沒有收集中的草稿");
    await handleLineWebhook(
      webhookRequest([event({ type: "message", source: owner, message: { id: "401", type: "image" } })]),
      { transport },
    );
    await send("預覽");
    expect(replies()[2].some((m) => m.type === "flex")).toBe(true);
    await send("取消");
    expect(JSON.stringify(replies()[3])).toContain("已取消");
    const cancelled = (await listDraftsForAdmin()).filter((d) => d.source === "line");
    expect(cancelled).toHaveLength(0);
    expect((await listPublishedPosts()).every((p) => p.source !== "line")).toBe(true);
  });

  it("buildDraftPreviewFlex uses absolute https cover images only", async () => {
    const seed = (await listPublishedPosts())[0];
    const flex = buildDraftPreviewFlex(seed, "https://haofada.test") as { contents: { hero?: { url: string } } };
    expect(flex.contents.hero?.url).toMatch(/^https:\/\/haofada\.test\/cases\//);
    const local = buildDraftPreviewFlex(seed, "http://localhost:3000") as { contents: { hero?: unknown } };
    expect(local.contents.hero).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
describe("shortcut upload API", () => {
  const url = "http://localhost/api/journal/shortcut-upload";

  it("rejects missing or wrong bearer tokens and is disabled without a token", async () => {
    const body = JSON.stringify({ note: "x" });
    const headers = { "content-type": "application/json" };
    expect((await handleShortcutUpload(new Request(url, { method: "POST", headers, body }))).status).toBe(401);
    expect(
      (await handleShortcutUpload(new Request(url, { method: "POST", headers: { ...headers, authorization: "Bearer wrong" }, body }))).status,
    ).toBe(401);
    vi.stubEnv("JOURNAL_SHORTCUT_TOKEN", "");
    expect(
      (await handleShortcutUpload(new Request(url, { method: "POST", headers: { ...headers, authorization: "Bearer x" }, body }))).status,
    ).toBe(503);
  });

  it("accepts multipart photos + note, strips EXIF and pushes the LINE preview", async () => {
    const { transport, calls } = mockTransport();
    const form = new FormData();
    form.append("photos", new Blob([new Uint8Array(jpegWithMetadata())], { type: "image/jpeg" }), "IMG_0001.jpg");
    form.append("photos", new Blob([new Uint8Array(pngWithMetadata())], { type: "image/png" }), "IMG_0002.png");
    form.append("note", "GP125 煞車來令片更換");
    form.append("batch_date", "2026-12-20");
    const res = await handleShortcutUpload(
      new Request(url, { method: "POST", headers: { authorization: `Bearer ${SHORTCUT_KEY}` }, body: form }),
      { transport },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({ ok: true, photoCount: 2, status: "preview_ready", lineNotified: true });
    expect(json.title).toContain("GP125");
    expect(json.previewUrl).toBe(`https://haofada.test/admin/journal?draft=${json.draftId}`);
    const draft = await getDraft(json.draftId);
    expect(draft).toMatchObject({ source: "shortcut", batchDate: "2026-12-20" });
    expect(draft!.photos.every((p) => p.exifStripped)).toBe(true);
    const pushes = calls.filter((c) => c.url.endsWith("/message/push"));
    expect(pushes.map((p) => (p.body as { to: string }).to)).toContain(OWNER);
    expect(JSON.stringify(pushes[0].body)).toContain("iPhone 相簿捷徑");
    expect(await getPublishedPostBySlug(draft!.slug!)).toBeNull();
  });

  it("accepts JSON base64 photos into the same store and rejects HEIC", async () => {
    vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "");
    const res = await handleShortcutUpload(
      new Request(url, {
        method: "POST",
        headers: { authorization: `Bearer ${SHORTCUT_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({
          note: "SUI 換電瓶",
          photos: [
            { filename: "a.png", mimeType: "image/png", dataBase64: pngWithMetadata().toString("base64") },
            { filename: "b.heic", mimeType: "image/heic", dataBase64: pngWithMetadata().toString("base64") },
          ],
        }),
      }),
    );
    const json = await res.json();
    expect(json).toMatchObject({ ok: true, photoCount: 1, lineNotified: false });
    expect(json.rejected[0].filename).toBe("b.heic");
    const drafts = await listDraftsForAdmin();
    expect(drafts.find((d) => d.id === json.draftId)?.serviceTags).toEqual(["電瓶"]);
  });
});
