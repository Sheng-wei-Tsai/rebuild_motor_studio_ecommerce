// Instagram through a mock server on 127.0.0.1. The question behind every test:
// could this ever put the same post up twice, or hold back the website?

import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as igPhoto } from "@/app/ig-photo/[file]/route";
import { accountStatus, instagramReady, renewToken } from "@/lib/instagram/account";
import { vehicleCaption } from "@/lib/instagram/content";
import { getJob, requestInstagram, runInstagram, tidyInstagram } from "@/lib/instagram/queue";
import { getDraft, resetMemoryJournalStore } from "@/lib/journal/store";
import { ingestBatch } from "@/lib/journal/pipeline";
import { postToInstagram, publishBike, publishJournal } from "@/lib/post/publish";
import { memoryTable } from "@/lib/store/table";
import { addPhotoToVehicle, createVehicle, getVehicle, setVehicleStatus } from "@/lib/vehicles/store";
import { MetaServer } from "../fixtures/meta-server";

let meta: MetaServer;
const jobs = () => memoryTable<Record<string, unknown>>("instagram_posts", [["id"]]);
const hurry = () => jobs().update({}, { next_attempt_at: new Date(Date.now() - 1000).toISOString(), lease_until: new Date(Date.now() - 1000).toISOString() });
const run = (extra = {}) => runInstagram({ budgetMs: 30_000, pause: async () => {}, ...extra });
const photo = async (n: number, width = 80, height = 60) => ({
  mimeType: "image/jpeg",
  data: await sharp({ create: { width, height, channels: 3, background: { r: n * 40, g: 90, b: 200 - n } } }).jpeg().toBuffer(),
});
async function article(photos = 2) {
  const { draft } = await ingestBatch({ source: "admin", ownerRef: "test", photos: await Promise.all(Array.from({ length: photos }, (_, i) => photo(i))), note: "迪爵 換機油" });
  return publishJournal(draft.id, { confirmPrivacy: true, instagram: true });
}

beforeEach(async () => {
  resetMemoryJournalStore();
  meta = new MetaServer();
  vi.stubEnv("INSTAGRAM_GRAPH_BASE", await meta.start());
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "true");
  vi.stubEnv("INSTAGRAM_ACCESS_TOKEN", "IGfixture-token-000000000000000000");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://haofada.test");
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "x");
  vi.stubEnv("LINE_OWNER_USER_IDS", "Uowner");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await meta.stop();
});

describe("posting", () => {
  it("puts up one carousel and brings the link back to the article", async () => {
    const live = await article(3);
    expect(live).toMatchObject({ status: "published", igStatus: "pending" });
    meta.processing = 2;
    await run();
    expect(meta.posts).toHaveLength(1);
    expect(meta.posts[0].children).toHaveLength(3);
    expect(meta.containers.get(meta.posts[0].children[0])!.body.image_url).toBe(`https://haofada.test/ig-photo/${live.photos[0].id}.jpg`);
    expect(await getDraft(live.id)).toMatchObject({ igStatus: "published", igPermalink: `https://www.instagram.com/p/${meta.posts[0].id}/` });
    expect(meta.requests.every((r) => r.token.startsWith("IGfixture"))).toBe(true);
  });

  it("uses a single post for a single photo", async () => {
    await article(1);
    await run();
    expect(meta.posts).toHaveLength(1);
    expect(meta.posts[0].children).toHaveLength(0);
    expect(meta.posts[0].caption).toContain("迪爵");
  });

  it("asking again, or two servers at once, never makes a second post", async () => {
    const live = await article();
    await requestInstagram("journal", live.id);
    await Promise.all([run(), run(), run()]);
    await publishJournal(live.id, { instagram: true });
    await hurry();
    await run();
    expect(meta.posts).toHaveLength(1);
  });

  it("finds its own post when Meta published it but the answer was lost", async () => {
    const live = await article();
    meta.meddle = (m, p, n) => (m === "POST" && p.endsWith("/media_publish") && n === 1 ? "drop-after" : undefined);
    await run();
    expect(await getJob("journal", live.id)).toMatchObject({ status: "pending", step: "publishing" });
    await hurry();
    await run();
    expect(meta.posts).toHaveLength(1);
    expect((await getDraft(live.id))!.igPermalink).toContain(meta.posts[0].id);
  });

  it("publishes the same container when the request never arrived", async () => {
    await article();
    meta.meddle = (m, p, n) => (m === "POST" && p.endsWith("/media_publish") && n === 1 ? "drop-before" : undefined);
    await run();
    const made = meta.containers.size;
    await hurry();
    await run();
    expect(meta.posts).toHaveLength(1);
    expect(meta.containers.size).toBe(made);
  });

  it("carries on after a server stopped between publishing and writing it down", async () => {
    const live = await article();
    await run();
    await jobs().update({}, { status: "pending", step: "publishing", media_id: null, permalink: null });
    await hurry();
    await run();
    expect(meta.posts).toHaveLength(1);
    expect(await getJob("journal", live.id)).toMatchObject({ status: "published" });
  });

  it("does not post something taken off the site in the meantime", async () => {
    const v = await createVehicle({ kind: "used", source: "phone", ownerRef: "t", text: "二手車 勁戰 125 45000元" });
    await addPhotoToVehicle(v.id, await photo(1));
    await publishBike(v.id, { confirmPrivacy: true, instagram: true });
    await setVehicleStatus(v.id, "unlisted");
    await run();
    expect(meta.posts).toHaveLength(0);
    expect((await getVehicle(v.id))!.igStatus).toBe("failed");
  });
});

describe("failures", () => {
  const broken = { status: 500, body: { error: { code: 2, is_transient: true } } };

  it("tries a limited number of times, tells the owner once, and leaves the website alone", async () => {
    const live = await article();
    meta.meddle = (m, p) => (m === "POST" && p.endsWith("/media") ? broken : undefined);
    const pushes: string[] = [];
    const transport = async (_: string, init: RequestInit) => (pushes.push(String(init.body)), new Response("{}"));
    for (let i = 0; i < 9; i++) {
      await run({ tell: true, transport });
      await hurry();
    }
    expect(await getJob("journal", live.id)).toMatchObject({ status: "failed", attempts: 5 });
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toContain("官網不受影響");
    expect(await getDraft(live.id)).toMatchObject({ status: "published", igStatus: "failed" });

    meta.meddle = () => undefined; // the owner presses 「再試一次」
    await publishJournal(live.id, { instagram: true });
    await run();
    expect(meta.posts).toHaveLength(1);
  });

  it("stops at once for a dead token and says what to do", async () => {
    const live = await article();
    meta.meddle = () => ({ status: 400, body: { error: { code: 190 } } });
    const news = await postToInstagram("journal", live.id, { budgetMs: 5000 });
    expect(news).toContain("權杖已失效");
    expect(await getJob("journal", live.id)).toMatchObject({ status: "failed", owner_told: true });
  });

  it("waits without using up attempts when the daily limit is reached", async () => {
    const live = await article();
    meta.used = 50;
    await run();
    expect(await getJob("journal", live.id)).toMatchObject({ status: "pending", attempts: 0 });
    expect(meta.containers.size).toBe(0);
  });

  it("picks up an article whose place in the queue was lost", async () => {
    await article();
    await jobs().remove({});
    await tidyInstagram();
    await run();
    expect(meta.posts).toHaveLength(1);
  });

  it("does nothing at all while it is switched off", async () => {
    vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "");
    expect(instagramReady()).toBe(false);
    const live = await article();
    expect(live.igStatus).toBe("not_configured");
    await run();
    expect(meta.requests).toHaveLength(0);
  });

  it("refuses to send the token anywhere but Meta or this computer", async () => {
    vi.stubEnv("INSTAGRAM_GRAPH_BASE", "https://evil.example");
    const { graphBase } = await import("@/lib/instagram/client");
    expect(graphBase()).toBe("https://graph.instagram.com");
  });
});

it("renews the token by itself and stores it encrypted", async () => {
  await article();
  await run();
  const accounts = memoryTable<Record<string, unknown>>("instagram_account", [["id"]]);
  await accounts.update({}, { refreshed_at: new Date(Date.now() - 8 * 86_400_000).toISOString() });
  expect(await renewToken()).toBeNull();
  const [row] = await accounts.find({});
  expect(row.token_box).toBeTruthy();
  expect(JSON.stringify(row)).not.toContain("IGfixture");
  await article(1);
  await run();
  expect(meta.requests.at(-1)!.token).toBe("IGfixture-token-000000000000000000+");
  expect(JSON.stringify(await accountStatus())).not.toContain("IGfixture");
});

it("serves Instagram an upright JPEG in an allowed shape, and only for public photos", async () => {
  const { draft } = await ingestBatch({ source: "admin", ownerRef: "test", photos: [await photo(1, 600, 1400)], note: "迪爵 換機油" });
  const ask = () => igPhoto(new Request("http://x"), { params: Promise.resolve({ file: `${draft.photos[0].id}.jpg` }) });
  expect(draft.photos[0].mimeType).toBe("image/webp"); // what is stored; Meta is never given this
  expect((await ask()).status).toBe(404);
  await publishJournal(draft.id, { confirmPrivacy: true });
  const res = await ask();
  expect(res.headers.get("content-type")).toBe("image/jpeg");
  const { width, height, format } = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
  expect(format).toBe("jpeg");
  expect(width! / height!).toBeGreaterThanOrEqual(0.8);
  expect(width! / height!).toBeLessThanOrEqual(1.91);
});

it("a bike's caption only says what the shop said", () => {
  const caption = vehicleCaption({ kind: "used", name: "勁戰 125", brand: "山葉", year: null, displacementCc: null, mileageKm: 23000, priceTwd: null, color: "", note: "" });
  expect(caption).toContain("里程：23,000 公里");
  expect(caption).toContain("價格請洽門市");
  expect(caption).not.toMatch(/NT\$|年份/);
});
