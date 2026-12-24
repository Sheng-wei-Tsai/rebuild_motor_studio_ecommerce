// LINE as the owner uses it: photos in any order, sent twice, from two people
// at once, for a repair or for a bike, in a chat or in the staff group.

import { createHmac } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveDraftForOwner, getDraft, listDraftsForAdmin, listPublishedPosts, resetMemoryJournalStore } from "@/lib/journal/store";
import { handleLineWebhook, type WebhookDeps } from "@/lib/line/webhook";
import { memoryTable } from "@/lib/store/table";
import { listPublicVehicles, listVehicles } from "@/lib/vehicles/store";

const KEY = "fixture-channel";
const OWNER = `U${"1".repeat(32)}`;
const STAFF = `U${"2".repeat(32)}`;
const RIDER = `U${"9".repeat(32)}`;
const GROUP = `C${"a".repeat(32)}`;

type Msg = Record<string, unknown>;
let pictures: Map<string, Buffer>;
let calls: { url: string; body: { messages?: Msg[]; to?: string } }[];
let clock: number;
let seq = 0;

async function picture(n: number) {
  return sharp({ create: { width: 64, height: 48, channels: 3, background: { r: (n * 37) % 256, g: (n * 91) % 256, b: (n * 13) % 256 } } }).jpeg().toBuffer();
}
const transport = async (url: string, init: RequestInit) => {
  const id = /message\/([^/]+)\/content/.exec(url)?.[1];
  if (id) {
    const data = pictures.get(id) ?? (await picture(Number(id.replace(/\D/g, ""))));
    if (!data.length) return new Response("", { status: 404 });
    return new Response(new Uint8Array(data), { headers: { "content-type": "image/jpeg" } });
  }
  calls.push({ url, body: JSON.parse(String(init.body)) });
  return new Response("{}");
};
const replies = () => calls.filter((c) => c.url.endsWith("/message/reply")).map((c) => c.body.messages!);
const last = () => JSON.stringify(replies().at(-1) ?? "");

type Source = { type: string; userId?: string; groupId?: string };
const me: Source = { type: "user", userId: OWNER };
const event = (partial: object, source: Source = me) => ({
  webhookEventId: `ev-${++seq}`, replyToken: `r-${seq}`, timestamp: (clock += 1000), mode: "active", source, ...partial,
});
const image = (id: string, set?: [string, number, number], source?: Source) =>
  event({ type: "message", message: { id, type: "image", ...(set ? { imageSet: { id: set[0], index: set[1], total: set[2] } } : {}) } }, source);
const words = (text: string, source?: Source) => event({ type: "message", message: { id: `t${seq + 1}`, type: "text", text } }, source);
const tap = (data: string, source?: Source) => event({ type: "postback", postback: { data } }, source);

async function deliver(events: object[], deps: WebhookDeps = {}) {
  const body = JSON.stringify({ destination: "U", events });
  return handleLineWebhook(
    new Request("http://localhost/api/line/webhook", { method: "POST", headers: { "x-line-signature": createHmac("sha256", KEY).update(body).digest("base64") }, body }),
    { transport, pause: async () => {}, ...deps },
  );
}
/** Every postback in the last answer, by its action. */
function buttons(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of last().matchAll(/"data":"([^"]+)"/g)) out[new URLSearchParams(m[1]).get("action")!] ??= m[1];
  return out;
}
const bikes = async () => listVehicles(["draft", "published", "sold", "unlisted"]);
const journal = async (user = OWNER) => getActiveDraftForOwner(`line:${user}`);

beforeEach(() => {
  resetMemoryJournalStore();
  pictures = new Map();
  calls = [];
  clock = Date.now() - 3 * 3_600_000;
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("LINE_CHANNEL_SECRET", KEY);
  vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "fixture-access");
  vi.stubEnv("LINE_OWNER_USER_IDS", `${OWNER},${STAFF}`);
  vi.stubEnv("LINE_STAFF_GROUP_IDS", GROUP);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://haofada.test");
  vi.stubEnv("INSTAGRAM_PUBLISH_ENABLED", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("batches of photos", () => {
  it("answers once, after the last photo is in, and keeps the order they were picked in", async () => {
    await deliver([image("13", ["s1", 3, 3])]);
    expect(replies()).toHaveLength(0);
    await deliver([image("11", ["s1", 1, 3])]);
    expect(replies()).toHaveLength(0);
    await deliver([image("12", ["s1", 2, 3])]);
    expect(replies()).toHaveLength(1);
    expect(last()).toContain("已收第 3 張");
    expect((await journal())!.photos.map((p) => p.sourceKey)).toEqual(["line:11", "line:12", "line:13"]);
  });

  it("answers once when all photos arrive at the same moment", async () => {
    await Promise.all([1, 2, 3, 4, 5].map((n) => deliver([image(`2${n}`, ["s2", n, 5])])));
    expect(replies()).toHaveLength(1);
    expect((await listDraftsForAdmin()).filter((d) => d.source === "line")).toHaveLength(1);
    expect((await journal())!.photos).toHaveLength(5);
  });

  it("says which part of a batch did not make it", async () => {
    pictures.set("32", Buffer.alloc(0));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await deliver([image("31", ["s3", 1, 2]), image("32", ["s3", 2, 2])]);
    expect(replies()).toHaveLength(1);
    expect(last()).toContain("有 1 張沒有收進去");
    expect((await journal())!.photos).toHaveLength(1);
  });

  it("does not add the same photo twice, whether LINE or the owner repeats it", async () => {
    const first = image("41");
    await deliver([first]);
    expect(await (await deliver([first])).json()).toMatchObject({ duplicates: 1 });
    await deliver([{ ...first, webhookEventId: "another-delivery" }]);
    expect(last()).toContain("已經在草稿裡");
    pictures.set("42", await picture(41));
    await deliver([image("42")]);
    expect((await journal())!.photos).toHaveLength(1);
  });

  it("fetches a photo again when the server stopped half way", async () => {
    const e = image("51");
    await memoryTable<Record<string, unknown>>("line_webhook_events", [["webhook_event_id"]]).insert({
      webhook_event_id: e.webhookEventId, event_type: "message", source_user_id: OWNER, received_at: new Date().toISOString(),
      state: "working", lease_until: new Date(Date.now() - 1000).toISOString(), attempts: 1, photo: { messageId: "51", sentAt: e.timestamp }, batch_id: null,
    });
    await deliver([words("預覽")]);
    await deliver([words("預覽")]);
    expect((await journal())!.photos.map((p) => p.sourceKey)).toEqual(["line:51"]);
  });

  it("asks LINE to come back while another server still has the event", async () => {
    const e = image("61");
    await memoryTable<Record<string, unknown>>("line_webhook_events", [["webhook_event_id"]]).insert({
      webhook_event_id: e.webhookEventId, event_type: "message", source_user_id: OWNER, received_at: new Date().toISOString(),
      state: "working", lease_until: new Date(Date.now() + 60_000).toISOString(), attempts: 1, photo: { messageId: "61", sentAt: e.timestamp }, batch_id: null,
    });
    expect((await deliver([e])).status).toBe(503);
    expect(replies()).toHaveLength(0);
  });

  it("answers LINE before it downloads anything", async () => {
    let work: (() => Promise<void>) | undefined;
    const res = await deliver([image("71")], { defer: (w) => (work = w) });
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(0);
    expect(await journal()).toBeNull();
    await work!();
    expect((await journal())!.photos).toHaveLength(1);
  });

  it("drops a photo the owner takes back", async () => {
    await deliver([image("81"), image("82")]);
    await deliver([event({ type: "unsend", unsend: { messageId: "81" } })]);
    expect((await journal())!.photos.map((p) => p.sourceKey)).toEqual(["line:82"]);
  });
});

describe("a bike for sale", () => {
  it("photos, one sentence, one card, one tap, then sold", async () => {
    await deliver([image("101", ["b", 1, 2]), image("102", ["b", 2, 2])]);
    await deliver([words("二手車 勁戰 125 2019 23000公里 45000元")]);
    expect(replies().at(-1)![0].text).toContain("2 張照片已放到這台");
    expect(last()).toContain("NT$ 45,000");
    expect(last()).toContain("23,000 公里");
    expect((await journal())!.photos).toHaveLength(0);
    expect(await listPublicVehicles()).toHaveLength(0);

    const card = buttons();
    expect(card.v_publish_all).toBeUndefined(); // Instagram is not connected
    await deliver([tap(card.v_publish)]);
    const [live] = await listPublicVehicles("used");
    expect(live).toMatchObject({ name: "勁戰 125", year: 2019, mileageKm: 23000, priceTwd: 45000, sold: false });
    expect(live.photos).toHaveLength(2);
    expect(last()).toContain(`https://haofada.test/used-bikes/${live.id}`);

    await deliver([words("勁戰 已售出")]);
    expect((await listPublicVehicles("used"))[0].sold).toBe(true);
    await deliver([tap(buttons().v_relist)]);
    expect((await listPublicVehicles("used"))[0].sold).toBe(false);
    await deliver([words("勁戰 下架")]);
    expect(await listPublicVehicles("used")).toHaveLength(0);
  });

  it("shows what is missing and never fills it in", async () => {
    await deliver([words("二手車 迪爵 125"), image("111")]);
    await deliver([words("預覽")]);
    expect(last()).toContain("還沒寫：價格、里程、年份");
    expect(last()).toContain("沒寫，網站顯示「請洽門市」");
    await deliver([words("價格 42000")]);
    await deliver([words("里程 兩萬一")]);
    await deliver([tap(buttons().v_publish)]);
    expect((await listPublicVehicles())[0]).toMatchObject({ priceTwd: 42000, mileageKm: 21000, year: null });
  });

  it("leaves two bare numbers for the owner to explain", async () => {
    await deliver([words("二手車 勁戰 125 2019 23000 45000")]);
    expect(last()).toContain("看不懂這些數字：23000、45000");
    expect((await bikes())[0]).toMatchObject({ priceTwd: null, mileageKm: null });
  });

  it("does not take photos that already have a repair note", async () => {
    await deliver([image("121"), words("迪爵 換機油"), image("122"), words("二手車 勁戰 125 45000元")]);
    expect((await journal())!.photos.map((p) => p.sourceKey)).toEqual(["line:121"]);
    expect((await bikes())[0].photos.map((p) => p.sourceKey)).toEqual(["line:122"]);
  });

  it("does not take photos from much earlier", async () => {
    await deliver([image("131")]);
    clock += 2 * 3_600_000;
    await deliver([words("二手車 勁戰 125 45000元")]);
    expect((await journal())!.photos).toHaveLength(1);
    expect((await bikes())[0].photos).toHaveLength(0);
  });

  it("finds the right place for a photo that finishes after the sentence sent later", async () => {
    let release = () => {};
    const slow = new Promise<void>((r) => (release = r));
    const early = image("141");
    const sentence = words("二手車 勁戰 125 45000元");
    const waiting = deliver([early], { transport: async (url, init) => { if (url.includes("/content")) await slow; return transport(url, init); } });
    await new Promise((r) => setTimeout(r, 20));
    await deliver([sentence]);
    release();
    await waiting;
    expect((await bikes())[0].photos).toHaveLength(1);
    expect((await journal())?.photos ?? []).toHaveLength(0);
  });

  it("moves a batch either way with one tap", async () => {
    await deliver([image("151", ["m", 1, 2]), image("152", ["m", 2, 2])]);
    await deliver([tap(buttons().to_vehicle)]);
    expect((await bikes())[0].photos).toHaveLength(2);
    expect(last()).toContain("車名與價格");
    await deliver([words("勁戰 125 45000元")]); // no 「二手車」 needed: we just asked for it
    expect((await bikes())[0]).toMatchObject({ name: "勁戰 125", priceTwd: 45000 });
    await deliver([tap(buttons().v_journal)]);
    expect(await bikes()).toHaveLength(0);
    expect((await journal())!.photos).toHaveLength(2);
  });

  it("asks where an unclear sentence belongs", async () => {
    await deliver([image("161"), words("二手車 勁戰 125 45000元"), words("換過電瓶和前輪")]);
    expect(last()).toContain("這句話要放哪裡");
    const ask = buttons();
    await deliver([tap(ask.p_note)]);
    expect((await bikes())[0].note).toBe("換過電瓶和前輪");
    expect(await journal()).toBeTruthy();
    expect((await journal())!.rawNotes).toBe("");
    await deliver([tap(ask.p_journal)]); // the other button on the same question
    expect(last()).toContain("已經處理過了");
  });

  it("asks before treating a sale-like sentence as anything", async () => {
    await deliver([words("勁戰 125 2019 23000公里 45000")]);
    expect(last()).toContain("這是要賣的車，還是維修紀錄");
    expect(await bikes()).toHaveLength(0);
    await deliver([tap(buttons().p_used)]);
    expect((await bikes())[0].name).toBe("勁戰 125");
  });

  it("a repair note can always be sent with 「日誌」", async () => {
    await deliver([image("171"), words("二手車 勁戰 125 45000元"), words("日誌 迪爵 換機油"), image("172")]);
    expect((await journal())!.rawNotes).toBe("迪爵 換機油");
    expect((await journal())!.photos.map((p) => p.sourceKey)).toEqual(["line:172"]);
  });

  it("two bikes in a row keep their own photos", async () => {
    await deliver([image("181"), words("二手車 勁戰 125 45000元"), image("182"), image("183"), words("二手車 迪爵 125 38000元")]);
    const all = await bikes();
    expect(all.find((v) => v.name === "勁戰 125")!.photos.map((p) => p.sourceKey)).toEqual(["line:181"]);
    expect(all.find((v) => v.name === "迪爵 125")!.photos.map((p) => p.sourceKey)).toEqual(["line:182", "line:183"]);
  });

  it("name first, then photos, also keeps them apart", async () => {
    await deliver([words("二手車 勁戰 125 45000元"), image("191"), words("二手車 迪爵 125 38000元"), image("192")]);
    const all = await bikes();
    expect(all.find((v) => v.name === "勁戰 125")!.photos.map((p) => p.sourceKey)).toEqual(["line:191"]);
    expect(all.find((v) => v.name === "迪爵 125")!.photos.map((p) => p.sourceKey)).toEqual(["line:192"]);
  });

  it("does not publish a photo the owner has not seen on the card", async () => {
    await deliver([image("201"), words("二手車 勁戰 125 45000元")]);
    const old = buttons().v_publish;
    await deliver([image("202")]);
    await deliver([tap(old)]);
    expect(last()).toContain("還沒有上架");
    expect(await listPublicVehicles()).toHaveLength(0);
    await deliver([tap(buttons().v_publish)]);
    expect((await listPublicVehicles())[0].photos).toHaveLength(2);
  });

  it("asks which bike when a name fits several", async () => {
    for (const [n, year] of [["211", 2018], ["212", 2020]] as const) {
      await deliver([image(n), words(`二手車 勁戰 125 ${year} 45000元`)]);
      await deliver([tap(buttons().v_publish)]);
    }
    await deliver([words("勁戰 已售出")]);
    expect(last()).toContain("是哪一台");
    expect((await listPublicVehicles()).filter((v) => v.sold)).toHaveLength(0);
    await deliver([words("已售出 勁戰 2018")]);
    expect((await listPublicVehicles()).filter((v) => v.sold).map((v) => v.year)).toEqual([2018]);
  });

  it("a sold message about no known bike changes nothing", async () => {
    await deliver([words("野狼 已售出")]);
    expect(last()).toContain("找不到車名有「野狼」的車");
    expect(await journal()).toBeNull();
  });
});

describe("a repair", () => {
  it("records genuine parts and the manual only when written", async () => {
    await deliver([image("301"), words("迪爵 換機油\n原廠零件：機油濾芯 15410-ABC-000\n依手冊：迪爵 125 維修手冊")]);
    const draft = (await journal())!;
    expect(draft.genuineParts).toEqual([{ name: "機油濾芯", partNo: "15410-ABC-000" }]);
    expect(draft.manualRef).toEqual({ title: "迪爵 125 維修手冊" });
    expect(draft.bodyMarkdown).not.toContain("15410");
    expect(last()).toContain("機油濾芯");
  });

  it("does not publish after new photos, and publishes once when two people tap", async () => {
    await deliver([image("311"), words("迪爵 換機油")]);
    const old = buttons().publish_web;
    const id = new URLSearchParams(old).get("draftId")!;
    await deliver([image("312"), tap(old)]);
    expect((await getDraft(id))!.status).toBe("preview_ready");
    expect(last()).toContain("還沒有發布");
    const now = buttons().publish_web;
    await Promise.all([deliver([tap(now)]), deliver([tap(now)])]);
    expect((await listPublishedPosts()).filter((p) => p.id === id)).toHaveLength(1);
  });

  it("「發布」 counts for the card that was shown, not for later photos", async () => {
    await deliver([image("321"), words("迪爵 換機油"), image("322"), words("發布")]);
    expect(last()).toContain("還沒有發布");
    await deliver([words("發布")]);
    expect(last()).toContain("已發布到官網");
  });
});

describe("two people and the staff group", () => {
  const inGroup = (userId: string, groupId = GROUP): Source => ({ type: "group", groupId, userId });

  it("two people at the same time work on their own drafts", async () => {
    const other: Source = { type: "user", userId: STAFF };
    await deliver([words("二手車 勁戰 125 45000元")]);
    await Promise.all([deliver([image("401")]), deliver([image("402", undefined, other)])]);
    expect((await bikes())[0].photos.map((p) => p.sourceKey)).toEqual(["line:401"]);
    expect((await journal(STAFF))!.photos.map((p) => p.sourceKey)).toEqual(["line:402"]);
  });

  it("collects photos from staff in the listed group and stays out of the talk", async () => {
    await deliver([image("411", undefined, inGroup(OWNER)), words("晚上吃什麼", inGroup(OWNER)), words("今天很忙", inGroup(RIDER)), image("412", undefined, inGroup(RIDER))]);
    expect(replies()).toHaveLength(1);
    expect((await journal())!.photos.map((p) => p.sourceKey)).toEqual(["line:411"]);
    expect((await journal())!.rawNotes).toBe("");
    await deliver([words("二手車 勁戰 125 45000元", inGroup(OWNER))]);
    expect((await bikes())[0].photos).toHaveLength(1);
  });

  it("ignores any other group, but tells an owner its id", async () => {
    const elsewhere = `C${"b".repeat(32)}`;
    await deliver([image("421", undefined, inGroup(OWNER, elsewhere)), words("群組ID", inGroup(RIDER, elsewhere)), words("預覽", inGroup(OWNER, elsewhere))]);
    expect(replies()).toHaveLength(0);
    expect(await journal()).toBeNull();
    await deliver([words("群組ID", inGroup(OWNER, elsewhere))]);
    expect(last()).toContain(elsewhere);
  });

  it("gives the sign-in link in a private chat only", async () => {
    await deliver([words("發文", inGroup(OWNER))]);
    expect(last()).not.toContain("#login=");
    await deliver([words("發文")]);
    expect(last()).toMatch(/https:\/\/haofada\.test\/post\?openExternalBrowser=1#login=[\w-]{43}/);
    await deliver([words("發文", { type: "user", userId: RIDER })]);
    expect(last()).not.toContain("#login=");
  });
});

it("says so when nothing can be stored, and lets LINE try again", async () => {
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:1");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = await deliver([image("501"), words("你好", { type: "user", userId: RIDER })]);
  expect(res.status).toBe(503);
  expect(JSON.stringify(replies()[0])).toContain("沒有存下來");
  expect(JSON.stringify(replies()[1])).toContain("預約進廠");
});
