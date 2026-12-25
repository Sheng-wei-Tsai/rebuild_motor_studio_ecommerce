// The staff side of the LINE account: photos in, one card back, one tap to publish.
//
// Photos arrive without saying what they are, in any order, sometimes twice and
// sometimes on two servers at once. So every photo is filed by the time the
// owner sent it, every reply says where it went, and moving a batch to the other
// place is one tap.

import { createHash } from "node:crypto";
import { deskUrl } from "@/lib/admin/config";
import { instagramReady } from "@/lib/instagram/account";
import type { Fetch } from "@/lib/instagram/client";
import { importNews, runImport } from "@/lib/import/run";
import { ImagePrivacyError } from "@/lib/journal/exif";
import { photoDigest } from "@/lib/journal/blobs";
import {
  addPhotoToDraft, adoptDraft, appendNoteAndGeneratePreview, cancelDraft, dropPhotoBySource, getActiveDraftForOwner, getDraft,
  getOrCreateTodayDraft, regenerateDraftCopy,
} from "@/lib/journal/store";
import { JournalError, MAX_PHOTOS_PER_DRAFT, type JournalDraft } from "@/lib/journal/types";
import { buildDraftPreviewFlex, fetchLineMessageContent, showWorking, siteUrl, text, type LineMessage, type LineTransport } from "@/lib/line/client";
import { batchResult, onlyOnce, photosInFlight, type PhotoRef } from "@/lib/line/events";
import { BATCH_GAP_MS, getSession, saveSession, takePending, VEHICLE_IDLE_MS, type Session } from "@/lib/line/session";
import { buildVehicleList, buildVehiclePreview, choices, saying, statusReply } from "@/lib/line/vehicle-messages";
import { createLoginLink } from "@/lib/post/devices";
import { postToInstagram, publishBike, publishJournal } from "@/lib/post/publish";
import { looksLikeVehicle, parseCorrection, parseVehicle, vehicleKind } from "@/lib/vehicles/parse";
import {
  addPhotoToVehicle, cancelVehicle, correctVehicle, createVehicle, describeVehicle, dropVehiclePhotoBySource, getVehicle, givePhotosToJournal,
  listVehicles, matchVehicles, movePhotosBetweenVehicles, setVehicleStatus, takePhotosFromJournal,
} from "@/lib/vehicles/store";
import { KIND_NAME, vehiclePath, type Vehicle, type VehicleKind, type VehicleStatus } from "@/lib/vehicles/types";

export type OwnerContext = {
  userId: string;
  ownerRef: string;
  /** When the owner sent it, by LINE's clock. */
  at: number;
  /** Stays the same when LINE sends the event again. */
  eventKey: string;
  group: boolean;
  transport?: LineTransport;
  fetch?: Fetch;
  pause?: (ms: number) => Promise<void>;
  reply: (messages: LineMessage[]) => Promise<void>;
};

/** Meta usually needs 5 to 15 seconds. A LINE reply token lasts about a minute. */
const INSTAGRAM_BUDGET_MS = 25_000;
const nap = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 10);
const quick = (label: string, data: string): [string, string] => [label, data];

// ---------------------------------------------------------------------------
// Which draft is this about?
// ---------------------------------------------------------------------------

/** The bike being listed, however long ago it was touched. */
async function openVehicle(s: Session): Promise<Vehicle | null> {
  const v = s.vehicle_id ? await getVehicle(s.vehicle_id) : null;
  return v?.status === "draft" ? v : null;
}
const isFresh = (s: Session, at: number) => at - s.touched_at < VEHICLE_IDLE_MS;
const belongsToVehicle = (s: Session, sentAt: number) => s.vehicle_id !== null && isFresh(s, sentAt) && sentAt >= s.since;

/** The photos sent in one go before `at`: no pause longer than 15 minutes, nothing from before the last note. */
export function latestBurst(photos: { id: string; sentAt?: number | null }[], at: number, after: number, reach = 60 * 60_000) {
  const mine = photos.filter((p) => p.sentAt && p.sentAt > after && p.sentAt <= at + 60_000).sort((a, b) => b.sentAt! - a.sentAt!);
  const burst: typeof mine = [];
  // The name often follows a few minutes after the photos; an hour later it is about something else.
  let edge = mine.length && at - mine[0].sentAt! <= reach ? Math.min(at, mine[0].sentAt!) : at;
  for (const p of mine) {
    if (edge - p.sentAt! > BATCH_GAP_MS) break;
    burst.push(p);
    edge = Math.min(edge, p.sentAt!);
  }
  return { ids: burst.map((p) => p.id), start: edge };
}

/** `tapped`: the owner pressed 「這是二手車」 under photos that are in the journal draft. */
async function startVehicle(ctx: OwnerContext, kind: VehicleKind, words: string, tapped = false): Promise<{ vehicle: Vehicle; moved: number; from: Vehicle | null }> {
  const s = await getSession(ctx.ownerRef);
  const previous = tapped ? null : await openVehicle(s);
  const said = parseVehicle(words, kind);

  // Said again, or the name comes after the photos: same bike, not a second one.
  if (previous && isFresh(s, ctx.at) && (!previous.name || previous.name === said.name || !said.name)) {
    const vehicle = said.name || !previous.name ? await describeVehicle(previous.id, words, kind) : previous;
    await saveSession(ctx.ownerRef, { touched_at: ctx.at, last_note_at: ctx.at });
    return { vehicle, moved: 0, from: null };
  }

  const vehicle = await createVehicle({ kind, source: "line", ownerRef: ctx.ownerRef, text: words, id: `${kind === "used" ? "u" : "n"}-${short(`${ctx.ownerRef}|${ctx.eventKey}`)}` });
  let moved = 0;
  let from: Vehicle | null = null;
  let start = ctx.at;
  if (previous && isFresh(s, ctx.at)) {
    // Someone who sends photos first, then the name, has already sent this bike's photos.
    const photosFirst = previous.photos.some((p) => p.sentAt && p.sentAt < Date.parse(previous.createdAt) && p.sentAt < s.last_note_at);
    const next = previous.photos.filter((p) => p.sentAt && p.sentAt > s.last_note_at);
    if (photosFirst && next.length) {
      moved = await movePhotosBetweenVehicles(previous.id, vehicle.id, next.map((p) => p.id));
      from = previous;
      start = Math.min(...next.map((p) => p.sentAt!));
    }
  } else {
    const draft = await getActiveDraftForOwner(ctx.ownerRef);
    if (draft) {
      const burst = tapped ? latestBurst(draft.photos, ctx.at, 0, Infinity) : latestBurst(draft.photos, ctx.at, s.last_note_at);
      start = burst.start;
      if (burst.ids.length) moved = await takePhotosFromJournal(vehicle.id, draft.id, burst.ids);
    }
  }
  // Photos of this batch that are still downloading were sent before this message.
  await saveSession(ctx.ownerRef, { vehicle_id: vehicle.id, since: Math.max(tapped ? 0 : s.last_note_at + 1, start - BATCH_GAP_MS), last_note_at: ctx.at, touched_at: ctx.at, pending_text: "" });
  return { vehicle: (await getVehicle(vehicle.id)) ?? vehicle, moved, from };
}

/** Photos sent a moment ago may still be downloading on another server. */
async function waitForPhotos(ctx: OwnerContext) {
  for (let i = 0; i < 16 && (await photosInFlight(ctx.userId)) > 0; i++) await (ctx.pause ?? nap)(500);
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

export type PhotoOutcome = { ok: true; place: "vehicle" | "journal"; id: string; added: boolean } | { ok: false; reason: string };

async function download(messageId: string, ctx: Pick<OwnerContext, "transport" | "pause">) {
  for (let i = 0; ; i++) {
    try {
      return await fetchLineMessageContent(messageId, { transport: ctx.transport });
    } catch (error) {
      if (i >= 2) throw error;
      await (ctx.pause ?? nap)(400 * (i + 1));
    }
  }
}

export async function storePhoto(photo: PhotoRef, ctx: Pick<OwnerContext, "ownerRef" | "transport" | "pause">): Promise<PhotoOutcome> {
  const arrival = { sourceKey: `line:${photo.messageId}`, sentAt: photo.sentAt, setId: photo.setId, setIndex: photo.setIndex };
  try {
    const content = await download(photo.messageId, ctx);
    const s = await getSession(ctx.ownerRef);
    const v = belongsToVehicle(s, photo.sentAt) ? await openVehicle(s) : null;
    if (v) {
      const { added } = await addPhotoToVehicle(v.id, content, arrival);
      await saveSession(ctx.ownerRef, { touched_at: Math.max(s.touched_at, photo.sentAt) });
      return { ok: true, place: "vehicle", id: v.id, added };
    }
    const today = await getOrCreateTodayDraft({ source: "line", ownerRef: ctx.ownerRef });
    const { photo: saved, added } = await addPhotoToDraft(today.id, content, arrival);
    // 「二手車 …」 may have been handled elsewhere while this photo was downloading.
    const now = await getSession(ctx.ownerRef);
    if (now.vehicle_id && now.vehicle_id !== s.vehicle_id && belongsToVehicle(now, photo.sentAt)) {
      await takePhotosFromJournal(now.vehicle_id, today.id, [saved.id]);
      return { ok: true, place: "vehicle", id: now.vehicle_id, added };
    }
    return { ok: true, place: "journal", id: today.id, added };
  } catch (error) {
    const known = error instanceof ImagePrivacyError || error instanceof JournalError;
    if (!known) console.error("line photo failed:", error instanceof Error ? error.name : "error");
    return { ok: false, reason: known ? (error as Error).message : "照片下載失敗，請再傳一次。" };
  }
}

/** One answer per batch, after its last photo is in, whichever that is. */
export async function answerPhoto(photo: PhotoRef, outcome: PhotoOutcome, ctx: OwnerContext) {
  let failed = 0;
  if (photo.setId && photo.setTotal && photo.setTotal > 1) {
    const result = await batchResult(photo.setId, photo.setTotal);
    if (!result || !(await onlyOnce(`set:${photo.setId}`))) return;
    failed = result.failed;
  } else if (!outcome.ok) {
    await ctx.reply([text(`這張照片沒有收進草稿：${outcome.reason}`)]);
    return;
  }
  const trouble = failed ? `\n⚠️ 有 ${failed} 張沒有收進去${outcome.ok ? "" : `（${outcome.reason}）`}。每篇最多 ${MAX_PHOTOS_PER_DRAFT} 張，請把沒收到的再傳一次。` : "";
  if (!outcome.ok) {
    await ctx.reply([text(trouble.trim() || outcome.reason)]);
    return;
  }
  const again = outcome.added || photo.setId ? "" : "這張已經在草稿裡了，不會重複。\n";
  if (outcome.place === "vehicle") {
    const v = await getVehicle(outcome.id);
    if (!v) return;
    await ctx.reply([
      choices(`${again}已收進${KIND_NAME[v.kind]}「${v.name || "還沒有車名"}」，共 ${v.photos.length} 張（已清除 GPS 定位）。${v.name ? "" : "\n請傳一句車名與價格，例如「勁戰 125 2019 23000公里 45000元」。"}${trouble}`, [
        quick("看預覽", `action=v_show&id=${v.id}`),
        quick("這是維修日誌", `action=v_journal&id=${v.id}`),
      ]),
    ]);
    return;
  }
  const draft = await getDraft(outcome.id);
  if (!draft) return;
  await ctx.reply([
    choices(`${again}已收第 ${draft.photos.length} 張（已清除 GPS 定位），放在今天的維修日誌草稿。\n可繼續傳照、輸入一句施工說明，或按「看預覽」。${trouble}`, [
      quick("看預覽", `action=preview&draftId=${draft.id}`),
      quick("這是二手車", `action=to_vehicle&kind=used&draftId=${draft.id}`),
      quick("這是新車", `action=to_vehicle&kind=new&draftId=${draft.id}`),
    ]),
  ]);
}

export async function dropUnsent(messageId: string, ownerRef: string) {
  await dropPhotoBySource(ownerRef, `line:${messageId}`);
  await dropVehiclePhotoBySource(ownerRef, `line:${messageId}`);
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

async function sendVehicleCard(ctx: OwnerContext, v: Vehicle, lead?: string) {
  await saveSession(ctx.ownerRef, { shown: photoDigest(v.photos) });
  const missing = [v.priceTwd === null ? "價格 " : "", v.kind === "used" && v.mileageKm === null ? "里程 " : "", v.year === null ? "年份 " : ""].filter(Boolean);
  const card = buildVehiclePreview(v, { instagram: instagramReady() });
  await ctx.reply([
    ...(lead ? [text(lead)] : []),
    card,
    ...(missing.length ? [text(`還沒寫：${missing.map((m) => m.trim()).join("、")}。不寫也可以上架，網站會顯示「請洽門市」。\n要補的話，直接傳例如「${missing[0]}${missing[0].startsWith("價格") ? "45000" : missing[0].startsWith("里程") ? "23000" : "2019"}」。`)] : []),
  ]);
}

async function sendJournalCard(ctx: OwnerContext, draft: JournalDraft, lead?: string) {
  await saveSession(ctx.ownerRef, { shown: photoDigest(draft.photos) });
  await ctx.reply([...(lead ? [text(lead)] : []), buildDraftPreviewFlex(draft, siteUrl(), { instagram: instagramReady() })]);
}

const problem = (error: unknown): string => {
  if (error instanceof JournalError || error instanceof ImagePrivacyError) return error.message;
  throw error;
};

async function goLiveJournal(ctx: OwnerContext, id: string, seen: string, instagram: boolean) {
  let live: JournalDraft;
  try {
    live = await publishJournal(id, { confirmPrivacy: true, seen, instagram });
  } catch (error) {
    if (error instanceof JournalError && error.code === "stale_preview") {
      await sendJournalCard(ctx, await appendNoteAndGeneratePreview(id), "照片在預覽後有變動，還沒有發布。請再看一次：");
      return;
    }
    await ctx.reply([text(`無法發布：${problem(error)}`)]);
    return;
  }
  await saveSession(ctx.ownerRef, { last_note_at: ctx.at });
  await announce(ctx, `✅ 已發布到官網：\n${siteUrl()}/journal/${live.slug}`, "journal", id, instagram);
}

async function goLiveVehicle(ctx: OwnerContext, id: string, seen: string, instagram: boolean) {
  let live: Vehicle;
  try {
    live = await publishBike(id, { confirmPrivacy: true, seen, instagram });
  } catch (error) {
    const v = await getVehicle(id);
    if (error instanceof JournalError && error.code === "stale_preview" && v) {
      await sendVehicleCard(ctx, v, "照片在預覽後有變動，還沒有上架。請再看一次：");
      return;
    }
    await ctx.reply([text(`無法上架：${problem(error)}`)]);
    return;
  }
  const s = await getSession(ctx.ownerRef);
  if (s.vehicle_id === id) await saveSession(ctx.ownerRef, { vehicle_id: null, last_note_at: ctx.at });
  await announce(ctx, `✅「${live.name}」已上架：\n${siteUrl()}${vehiclePath(live)}\n賣掉時傳「${live.name} 已售出」就好。`, "vehicle", id, instagram);
}

/** The site is already live here. Instagram gets a few seconds, so both can be told in one message. */
async function announce(ctx: OwnerContext, done: string, kind: "journal" | "vehicle", id: string, instagram: boolean) {
  if (!instagram) return ctx.reply([text(done)]);
  if (instagramReady() && !ctx.group) await showWorking(ctx.userId, 30, { transport: ctx.transport });
  const news = await postToInstagram(kind, id, { budgetMs: INSTAGRAM_BUDGET_MS, fetch: ctx.fetch, pause: ctx.pause });
  await ctx.reply([text(`${done}\n\n${news}`)]);
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

const HELP = [
  "直接傳照片，再傳一句話，就會收到預覽卡片，按一下才會公開。",
  "",
  "・維修日誌：傳照片＋「迪爵 換機油」",
  "　可加「原廠零件：機油濾芯 15410-XXX」「依手冊：…」",
  "・二手車：傳照片＋「二手車 勁戰 125 2019 23000公里 45000元」",
  "・新車：傳照片＋「新車 JET SL 158 黑 98000元」",
  "・修改：「價格 42000」「里程 21000」「顏色 黑」",
  "・賣掉了：「勁戰 已售出」　先收起來：「勁戰 下架」",
  "・庫存：看目前上架的車",
  "・預覽／發布／取消",
  "・發文：打開手機發文頁",
  "・匯入：馬上檢查共用資料夾",
].join("\n");

const STATUS_WORDS = "已售出|售出|賣掉了|賣掉|賣出了|賣出|已賣出|已賣|下架|重新上架|再上架";
function statusCommand(body: string): { to: "sold" | "unlisted" | "published"; words: string } | null {
  if (body.length > 40 || body.includes("\n")) return null;
  const m = new RegExp(`^(?:(${STATUS_WORDS})(?:\\s+(.+))?|(.+?)\\s*(${STATUS_WORDS}))$`).exec(body);
  if (!m) return null;
  const verb = m[1] ?? m[4];
  return { to: verb.includes("上架") ? "published" : verb === "下架" ? "unlisted" : "sold", words: (m[2] ?? m[3] ?? "").replace(/^(二手車|新車)\s*/, "").trim() };
}

async function changeStatus(ctx: OwnerContext, to: "sold" | "unlisted" | "published", words: string, original: string) {
  const from: VehicleStatus[] = to === "published" ? ["sold", "unlisted"] : to === "sold" ? ["published", "unlisted"] : ["published"];
  const all = await listVehicles(from);
  const found = words ? matchVehicles(all, words) : all;
  if (words && found.length === 1) {
    await ctx.reply([statusReply(await setVehicleStatus(found[0].id, to))]);
    return;
  }
  if (found.length) {
    await ctx.reply([buildVehicleList(found, "是哪一台？")]);
    return;
  }
  if (!words) {
    await ctx.reply([text(to === "published" ? "沒有已售出或下架的車。" : "目前沒有上架中的車。")]);
    return;
  }
  await saveSession(ctx.ownerRef, { pending_text: original });
  await ctx.reply([
    choices(`找不到車名有「${words}」的車。`, [
      ...(all.length ? [quick("看目前的車", "action=v_list")] : []),
      quick("這句是維修日誌", `action=p_journal&h=${short(original)}`),
    ]),
  ]);
}

async function journalNote(ctx: OwnerContext, note: string) {
  await saveSession(ctx.ownerRef, { vehicle_id: null, last_note_at: ctx.at, pending_text: "" });
  const draft = (await getActiveDraftForOwner(ctx.ownerRef)) ?? (await getOrCreateTodayDraft({ source: "line", ownerRef: ctx.ownerRef }));
  if (!note) {
    await ctx.reply([text("好，接下來的照片和文字會放進今天的維修日誌。")]);
    return;
  }
  const next = await appendNoteAndGeneratePreview(draft.id, note);
  await sendJournalCard(ctx, next, next.photos.length === 0 ? "已記下施工說明。接著傳施工照片，完成後回覆「預覽」。" : undefined);
}

async function vehicleWords(ctx: OwnerContext, kind: VehicleKind, words: string, tapped = false) {
  const { vehicle, moved, from } = await startVehicle(ctx, kind, words, tapped);
  const lead = from
    ? `最後傳的 ${moved} 張照片已放到這台，「${from.name}」的草稿還在（傳「庫存」可以看到）。`
    : moved ? `剛才傳的 ${moved} 張照片已放到這台。` : "";
  if (!vehicle.name) {
    await ctx.reply([
      saying(`${lead ? `${lead}\n` : ""}好，開始登記一台${KIND_NAME[kind]}。請傳照片，再傳一句車名與價格，例如：\n${kind === "used" ? "勁戰 125 2019 23000公里 45000元" : "JET SL 158 黑 98000元"}`, ["取消"]),
    ]);
    return;
  }
  await sendVehicleCard(ctx, vehicle, [lead, vehicle.photos.length ? "" : "接著請傳這台車的照片。"].filter(Boolean).join("\n") || undefined);
}

export async function handleOwnerText(body: string, ctx: OwnerContext) {
  if (/^(說明|help|指令)$/i.test(body)) return ctx.reply([text(HELP)]);
  if (/^(發文|發文頁|手機發文)$/.test(body)) return sendLogin(ctx);
  if (body === "庫存") return sendStock(ctx);
  if (body === "匯入") return importNow(ctx);

  const status = statusCommand(body);
  if (status && !(ctx.group && status.words && matchVehicles(await listVehicles(["published", "sold", "unlisted"]), status.words).length === 0))
    return changeStatus(ctx, status.to, status.words, body);

  const s = await getSession(ctx.ownerRef);
  const v = await openVehicle(s);

  if (/^(預覽|整理)$/.test(body)) {
    await waitForPhotos(ctx);
    const fresh = v && (await getVehicle(v.id));
    if (fresh) return sendVehicleCard(ctx, fresh);
    const active = await getActiveDraftForOwner(ctx.ownerRef);
    if (!active) return ctx.reply([text("目前沒有收集中的草稿，先傳施工照片吧。")]);
    return sendJournalCard(ctx, await appendNoteAndGeneratePreview(active.id));
  }
  if (body === "發布" || body === "上架") {
    // Typed, not tapped: it counts for the card that was shown last.
    if (v) return s.shown ? goLiveVehicle(ctx, v.id, s.shown, false) : sendVehicleCard(ctx, v);
    const active = await getActiveDraftForOwner(ctx.ownerRef);
    if (!active) return ctx.reply([text("沒有可發布的預覽。請先傳施工照片，再回覆「預覽」。")]);
    if (active.status !== "preview_ready" || !s.shown) return sendJournalCard(ctx, await appendNoteAndGeneratePreview(active.id), "還沒有發布。請先看過這張預覽：");
    return goLiveJournal(ctx, active.id, s.shown, false);
  }
  if (body === "取消") {
    if (v) return cancelBike(ctx, v.id);
    const active = await getActiveDraftForOwner(ctx.ownerRef);
    if (!active) return ctx.reply([text("目前沒有進行中的草稿。")]);
    await cancelDraft(active.id);
    await saveSession(ctx.ownerRef, { last_note_at: ctx.at });
    return ctx.reply([text(`已取消 ${active.batchDate} 的草稿（${active.photos.length} 張照片不會公開）。`)]);
  }

  const journal = /^(?:維修日誌|維修紀錄|日誌)(?:[\s:：,，]+([\s\S]*))?$/.exec(body);
  if (journal) return journalNote(ctx, (journal[1] ?? "").trim());

  const kind = vehicleKind(body);
  if (kind) {
    await waitForPhotos(ctx);
    return vehicleWords(ctx, kind, body);
  }

  if (v) {
    const fix = parseCorrection(body);
    if (fix && (Object.keys(fix.patch).length || isFresh(s, ctx.at))) {
      const { vehicle, problems } = (await correctVehicle(v.id, body))!;
      await saveSession(ctx.ownerRef, { touched_at: ctx.at, last_note_at: ctx.at });
      return sendVehicleCard(ctx, vehicle, problems.length ? `這句看不懂，沒有改：${problems.join("、")}` : "已更新：");
    }
  }
  // In a group people are talking to each other: only an unmistakable instruction counts.
  if (ctx.group) return;

  if (v && isFresh(s, ctx.at)) {
    if (!v.name) {
      await waitForPhotos(ctx);
      return vehicleWords(ctx, v.kind, body);
    }
    await saveSession(ctx.ownerRef, { pending_text: body });
    const h = short(body);
    return ctx.reply([
      choices(`正在登記「${v.name}」。這句話要放哪裡？\n「${body.slice(0, 60)}${body.length > 60 ? "…" : ""}」`, [
        quick("這台車的備註", `action=p_note&h=${h}`),
        quick("維修日誌", `action=p_journal&h=${h}`),
        quick("另一台二手車", `action=p_used&h=${h}`),
        quick("另一台新車", `action=p_new&h=${h}`),
      ]),
    ]);
  }
  if (looksLikeVehicle(body)) {
    await saveSession(ctx.ownerRef, { pending_text: body });
    const h = short(body);
    return ctx.reply([
      choices("這是要賣的車，還是維修紀錄？", [quick("二手車", `action=p_used&h=${h}`), quick("新車", `action=p_new&h=${h}`), quick("維修日誌", `action=p_journal&h=${h}`)]),
    ]);
  }
  await waitForPhotos(ctx);
  return journalNote(ctx, body);
}

async function sendStock(ctx: OwnerContext) {
  const list = [...(await listVehicles(["draft"], ctx.ownerRef)), ...(await listVehicles(["published"])), ...(await listVehicles(["sold", "unlisted"])).slice(0, 4)];
  if (!list.length) return ctx.reply([text("目前沒有登記的車。傳照片，再傳「二手車 車名 年份 里程 價格」就可以上架。")]);
  await ctx.reply([buildVehicleList(list), ...(list.length > 12 ? [text(`還有 ${list.length - 12} 台，請到後台看：\n${deskUrl()}/admin/vehicles`)] : [])]);
}

async function importNow(ctx: OwnerContext) {
  if (!ctx.group) await showWorking(ctx.userId, 30, { transport: ctx.transport });
  const r = await runImport({ budgetMs: 25_000, transport: ctx.transport });
  await ctx.reply([text(importNews(r))]);
}

async function sendLogin(ctx: OwnerContext) {
  if (ctx.group) return ctx.reply([text("登入連結只能給一個人用，請到和官方帳號的一對一聊天傳「發文」。")]);
  const { token, code, minutes } = await createLoginLink();
  // The part after # never reaches a server log. Outside LINE's own browser the sign-in lasts.
  await ctx.reply([
    text(`打開手機發文頁：\n${deskUrl()}/post?openExternalBrowser=1#login=${token}\n\n加到主畫面後如果要重新登入，輸入這組代碼：\n${code.slice(0, 4)} ${code.slice(4)}\n\n連結和代碼 ${minutes} 分鐘內有效，只能用一次，請不要轉傳。`),
  ]);
}

async function cancelBike(ctx: OwnerContext, id: string) {
  const v = await cancelVehicle(id);
  const s = await getSession(ctx.ownerRef);
  if (s.vehicle_id === id) await saveSession(ctx.ownerRef, { vehicle_id: null, last_note_at: ctx.at });
  await ctx.reply([text(`已取消「${v.name || KIND_NAME[v.kind]}」的草稿（${v.photos.length} 張照片不會公開）。`)]);
}

// ---------------------------------------------------------------------------
// Taps
// ---------------------------------------------------------------------------

export async function handleOwnerTap(params: URLSearchParams, ctx: OwnerContext): Promise<void> {
  const action = params.get("action") ?? "";
  const seen = params.get("seen") ?? "";

  if (action.startsWith("p_")) {
    const { pending_text } = await getSession(ctx.ownerRef);
    const words = pending_text && short(pending_text) === params.get("h") ? await takePending(ctx.ownerRef) : "";
    if (!words) return ctx.reply([text("這句話已經處理過了。要再記一次，請重新傳。")]);
    if (action === "p_journal") return journalNote(ctx, words);
    if (action === "p_used" || action === "p_new") return vehicleWords(ctx, action === "p_used" ? "used" : "new", words);
    const v = await openVehicle(await getSession(ctx.ownerRef));
    if (!v) return ctx.reply([text("這台車已不是草稿，備註沒有加上。")]);
    const { vehicle } = (await correctVehicle(v.id, `備註 ${[v.note, words].filter(Boolean).join("，").replace(/\n+/g, "，")}`))!;
    return sendVehicleCard(ctx, vehicle, "已加到備註：");
  }

  if (action === "v_list") return sendStock(ctx);
  if (action.startsWith("v_")) {
    const v = await getVehicle(params.get("id") ?? "");
    if (!v) return ctx.reply([text("找不到這台車，可能已被取消。")]);
    switch (action) {
      case "v_publish":
      case "v_publish_all":
        return goLiveVehicle(ctx, v.id, seen, action === "v_publish_all");
      case "v_show":
        if (v.status !== "draft") return ctx.reply([text(`「${v.name}」已不是草稿。`)]);
        // Looking at a draft again means working on it again.
        await waitForPhotos(ctx);
        await saveSession(ctx.ownerRef, { vehicle_id: v.id, since: ctx.at, touched_at: ctx.at, last_note_at: ctx.at });
        return sendVehicleCard(ctx, (await getVehicle(v.id)) ?? v);
      case "v_cancel":
        return cancelBike(ctx, v.id);
      case "v_sold":
        return ctx.reply([statusReply(await setVehicleStatus(v.id, "sold"))]);
      case "v_unlist":
        return ctx.reply([statusReply(await setVehicleStatus(v.id, "unlisted"))]);
      case "v_relist":
        return ctx.reply([statusReply(await setVehicleStatus(v.id, "published"))]);
      case "v_journal": {
        const draft = await getOrCreateTodayDraft({ source: "line", ownerRef: ctx.ownerRef });
        await saveSession(ctx.ownerRef, { vehicle_id: null, last_note_at: ctx.at });
        const moved = await givePhotosToJournal(v.id, draft.id);
        return ctx.reply([
          choices(`好，${moved} 張照片已改放到今天的維修日誌，這台車的草稿已取消。\n請傳一句施工說明，例如「迪爵 換機油」。`, [quick("看預覽", `action=preview&draftId=${draft.id}`)]),
        ]);
      }
    }
    return ctx.reply([text("未知的操作。")]);
  }

  const draft = await getDraft(params.get("draftId") ?? "");
  if (!draft) return ctx.reply([text("找不到這份草稿，可能已被刪除。")]);
  switch (action) {
    case "publish_web":
    case "publish_all":
      if (draft.status === "published" && action === "publish_web") return ctx.reply([text(`這篇已經在官網上了：\n${siteUrl()}/journal/${draft.slug}`)]);
      return goLiveJournal(ctx, draft.id, seen, action === "publish_all");
    case "regenerate":
      return sendJournalCard(ctx, await regenerateDraftCopy(draft.id), "已重新整理文案：");
    case "adopt":
      await adoptDraft(draft.id, ctx.ownerRef);
      await saveSession(ctx.ownerRef, { vehicle_id: null, last_note_at: ctx.at });
      return ctx.reply([text("好，請傳一句施工說明，例如「迪爵 換機油」，會加到這篇草稿。")]);
    case "preview":
      await waitForPhotos(ctx);
      return sendJournalCard(ctx, await appendNoteAndGeneratePreview(draft.id));
    case "cancel": {
      const done = await cancelDraft(draft.id);
      await saveSession(ctx.ownerRef, { last_note_at: ctx.at });
      return ctx.reply([text(`已取消草稿（${done.photos.length} 張照片不會公開）。`)]);
    }
    case "to_vehicle":
      return vehicleWords(ctx, params.get("kind") === "new" ? "new" : "used", "", true);
  }
  return ctx.reply([text("未知的操作。")]);
}
