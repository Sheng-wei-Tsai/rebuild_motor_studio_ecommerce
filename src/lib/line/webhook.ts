// LINE OA webhook: signature check -> claim each event -> answer LINE -> work.
// Owners (LINE_OWNER_USER_IDS) post photos and notes (lib/line/owner.ts); every
// other follower is a rider and only ever gets guidance links.
//
// LINE wants its 200 within two seconds, delivers photos of one batch as
// separate events in any order, and may deliver an event twice. Hence: events
// are claimed in the database first, the work runs after the response, and an
// event is only marked done when it is.

import { deskUrl } from "@/lib/admin/config";
import { getBookingStore } from "@/lib/booking/store";
import type { Fetch } from "@/lib/instagram/client";
import { markLineUnfollowed, upsertLineBinding } from "@/lib/journal/store";
import { JournalError } from "@/lib/journal/types";
import { bookingActionReply, LINE_BOOKING_ACTIONS } from "@/lib/line/booking-messages";
import {
  isOwnerLineUser,
  replyLineMessage,
  riderQuickReply,
  siteUrl,
  text,
  verifyLineSignature,
  type LineMessage,
  type LineTransport,
} from "@/lib/line/client";
import { claimEvent, claimStuckPhotos, finishEvent, type PhotoRef } from "@/lib/line/events";
import { answerPhoto, dropUnsent, handleOwnerTap, handleOwnerText, storePhoto, type OwnerContext, type PhotoOutcome } from "@/lib/line/owner";

type LineSource = { type: string; userId?: string; groupId?: string; roomId?: string };
type LineEvent = {
  type: string;
  webhookEventId?: string;
  timestamp?: number;
  replyToken?: string;
  source?: LineSource;
  message?: {
    id: string;
    type: string;
    text?: string;
    imageSet?: { id: string; index: number; total: number };
  };
  unsend?: { messageId: string };
  postback?: { data: string };
};

export type WebhookDeps = {
  transport?: LineTransport;
  /** Runs the work after the response has gone out. Without it, the response waits. */
  defer?: (work: () => Promise<void>) => void;
  fetch?: Fetch;
  pause?: (ms: number) => Promise<void>;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const ownerRefFor = (userId: string) => `line:${userId}`;

/** Photos downloaded and cleaned at the same time. Each can take tens of megabytes while it is worked on. */
const AT_ONCE = 3;

const staffGroups = () => (process.env.LINE_STAFF_GROUP_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const inGroup = (e: LineEvent) => e.source?.type === "group" || e.source?.type === "room";
const isStaffGroup = (e: LineEvent) => staffGroups().includes(e.source?.groupId ?? "");
const isOwner = (e: LineEvent) => isOwnerLineUser(e.source?.userId);

function photoOf(e: LineEvent): PhotoRef | null {
  if (e.type !== "message" || e.message?.type !== "image" || !isOwner(e) || (inGroup(e) && !isStaffGroup(e))) return null;
  const set = e.message.imageSet;
  return { messageId: e.message.id, sentAt: e.timestamp ?? Date.now(), ...(set ? { setId: set.id, setIndex: set.index, setTotal: set.total } : {}) };
}

export async function handleLineWebhook(request: Request, deps: WebhookDeps = {}): Promise<Response> {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret) return json({ error: "LINE webhook is not configured" }, 503);
  const raw = await request.text();
  if (!verifyLineSignature(raw, request.headers.get("x-line-signature"), secret))
    return json({ error: "invalid signature" }, 401);

  let events: LineEvent[];
  try {
    const parsed = JSON.parse(raw) as { events?: LineEvent[] };
    events = Array.isArray(parsed.events) ? parsed.events : [];
  } catch {
    return json({ error: "invalid body" }, 400);
  }

  const mine: LineEvent[] = [];
  const lost: LineEvent[] = [];
  let duplicates = 0;
  let busy = 0;
  for (const event of events) {
    if (!event.webhookEventId) {
      mine.push(event);
      continue;
    }
    try {
      const claim = await claimEvent(event.webhookEventId, event.type, event.source?.userId ?? null, photoOf(event));
      if (claim === "mine") mine.push(event);
      else if (claim === "busy") busy++;
      else duplicates++;
    } catch {
      // No database. A rider still gets an answer; the shop's photos cannot be kept.
      if (isOwner(event)) lost.push(event);
      else mine.push(event);
    }
  }

  const work = () => handleAll(mine, lost, deps);
  if (deps.defer) deps.defer(work);
  else await work();
  // Not 2xx: LINE delivers these again later, if redelivery is switched on.
  if (lost.length || busy) return json({ ok: false, processed: mine.length, duplicates, busy, lost: lost.length }, 503);
  return json({ ok: true, processed: mine.length, duplicates });
}

async function handleAll(events: LineEvent[], lost: LineEvent[], deps: WebhookDeps) {
  if (lost.length) {
    console.error("line webhook: store unavailable");
    await replyTo(lost[0], deps)([text("系統暫時收不到，剛才傳的沒有存下來。請過幾分鐘再傳一次。")]);
  }
  // Photos next to each other go together; everything else keeps its order.
  for (let i = 0; i < events.length; ) {
    let end = i;
    while (end < events.length && photoOf(events[end])) end++;
    if (end === i) await guard(events[i], () => handleEvent(events[i], deps));
    else await inTurn(events.slice(i, end), AT_ONCE, (e) => handlePhoto(e, deps));
    i = Math.max(end, i + 1);
  }
  await rescue(events, deps);
}

async function inTurn<T>(items: T[], width: number, run: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(width, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await run(item);
  }));
}

/** Never log request bodies or user ids (docs/service-privacy.md). */
const complain = (event: LineEvent, error: unknown) =>
  console.error("line webhook event failed:", event.type, error instanceof Error ? error.name : "error");

async function guard(event: LineEvent, run: () => Promise<void>) {
  let ok = true;
  try {
    await run();
  } catch (error) {
    ok = error instanceof JournalError;
    if (!ok) complain(event, error);
  }
  if (event.webhookEventId) await finishEvent(event.webhookEventId, ok).catch((error) => complain(event, error));
}

const replyTo = (event: LineEvent, deps: WebhookDeps) => async (messages: LineMessage[]) => {
  if (event.replyToken) await replyLineMessage(event.replyToken, messages, { transport: deps.transport });
};

function ownerContext(event: LineEvent, deps: WebhookDeps): OwnerContext {
  const userId = event.source!.userId!;
  return {
    userId,
    ownerRef: ownerRefFor(userId),
    at: event.timestamp ?? Date.now(),
    eventKey: event.webhookEventId ?? event.message?.id ?? String(event.timestamp),
    group: inGroup(event),
    transport: deps.transport,
    fetch: deps.fetch,
    pause: deps.pause,
    reply: replyTo(event, deps),
  };
}

async function handlePhoto(event: LineEvent, deps: WebhookDeps) {
  const photo = photoOf(event)!;
  const ctx = ownerContext(event, deps);
  const outcome: PhotoOutcome = await storePhoto(photo, ctx);
  try {
    // Marked before answering: the answer waits for the whole batch to be marked.
    if (event.webhookEventId) await finishEvent(event.webhookEventId, outcome.ok);
    await answerPhoto(photo, outcome, ctx);
  } catch (error) {
    complain(event, error);
  }
}

/** Photos whose server stopped half way are fetched again whenever the same person writes. */
async function rescue(events: LineEvent[], deps: WebhookDeps) {
  const owner = events.find((e) => isOwner(e))?.source?.userId;
  if (owner) await rescuePhotos(deps, owner).catch(() => console.error("line photo rescue failed"));
}
export async function rescuePhotos(deps: WebhookDeps, userId?: string): Promise<number> {
  const stuck = await claimStuckPhotos(userId);
  await inTurn(stuck, AT_ONCE, async (s) => {
    const outcome = await storePhoto(s.photo, { ownerRef: ownerRefFor(s.userId), transport: deps.transport, pause: deps.pause });
    await finishEvent(s.id, outcome.ok);
  });
  return stuck.length;
}

async function handleEvent(event: LineEvent, deps: WebhookDeps) {
  const userId = event.source?.userId;
  const reply = replyTo(event, deps);
  const base = siteUrl();
  const owner = isOwner(event);
  const body = (event.message?.text ?? "").trim();

  // In a group the account speaks only when staff speak to it. An owner can ask
  // for the group's id, to add it to the list; everything else stays silent.
  if (inGroup(event)) {
    if (!owner) return;
    if (event.type === "message" && body === "群組ID") {
      await reply([text(event.source?.groupId ? `這個群組的 ID：\n${event.source.groupId}\n${isStaffGroup(event) ? "已在名單內，可以直接在這裡傳照片。" : "請把它填進 LINE_STAFF_GROUP_IDS，才會收這個群組的照片。"}` : "這種聊天室不支援，請改用 LINE 群組。")]);
      return;
    }
    if (!isStaffGroup(event)) return;
  }

  if (event.type === "follow" && userId) {
    await reply([
      {
        ...text(
          "歡迎加入好發達車業 LINE！\n天母在地機車行，保養・維修・排氣定檢。\n\n預約進廠、看維修日誌或聯絡門市，請點下方選單。\n保養提醒與優惠訊息預設關閉，不會主動推播。",
        ),
        quickReply: riderQuickReply(base),
      },
    ]);
    await upsertLineBinding({ lineUserId: userId });
    return;
  }
  if (event.type === "unfollow" && userId) {
    await markLineUnfollowed(userId);
    return;
  }
  if (event.type === "unsend" && event.unsend && owner && userId) {
    await dropUnsent(event.unsend.messageId, ownerRefFor(userId));
    return;
  }

  if (event.type === "message" && event.message) {
    if (event.message.type === "text" && /^(我的ID|我的id|myid)$/i.test(body)) {
      await reply([text(userId ? `你的 LINE userId：\n${userId}` : "無法取得 userId（請在一對一聊天中傳送）。")]);
      return;
    }
    if (!owner || !userId) {
      await reply([
        {
          ...text("感謝傳訊給好發達車業！預約進廠、維修日誌、門市聯絡，請點下方選單或電話 (02) 2873-5552。"),
          quickReply: riderQuickReply(base),
        },
      ]);
      return;
    }
    if (event.message.type === "text") {
      await withAnswer(ownerContext(event, deps), (ctx) => handleOwnerText(body, ctx));
      return;
    }
    if (inGroup(event)) return;
    await reply([text("目前只支援照片與文字。LINE 相簿讀不到，請從手機相簿選照片直接傳，或傳「發文」打開手機發文頁。")]);
    return;
  }

  if (event.type === "postback" && event.postback) {
    if (!owner || !userId) {
      await reply([text("此操作僅限店家帳號。")]);
      return;
    }
    const params = new URLSearchParams(event.postback.data);
    if (Object.hasOwn(LINE_BOOKING_ACTIONS, params.get("action") ?? "")) {
      await reply([text(await handleBookingPostback(params))]);
      return;
    }
    await withAnswer(ownerContext(event, deps), (ctx) => handleOwnerTap(params, ctx));
  }
}

/** The shop always hears back, also when something broke. */
async function withAnswer(ctx: OwnerContext, run: (ctx: OwnerContext) => Promise<unknown>) {
  try {
    await run(ctx);
  } catch (error) {
    await ctx.reply([text(error instanceof JournalError ? error.message : "這次沒有完成，請再傳一次。如果一直不行，請到後台處理。")]).catch(() => null);
    throw error;
  }
}

/** Never throws: this delivery will not be retried, so the shop must hear about a failure. */
async function handleBookingPostback(params: URLSearchParams): Promise<string> {
  const action = LINE_BOOKING_ACTIONS[params.get("action")!];
  const id = params.get("id") ?? "";
  const rev = Number(params.get("rev"));
  if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isInteger(rev)) return "找不到這筆預約，可能已清除。";
  try {
    const store = getBookingStore();
    if (store) return bookingActionReply(await store.act(id, rev, action), action);
  } catch {
    console.error("booking postback failed");
  }
  return `這次操作沒有完成，請稍後再按一次，或到後台處理：\n${deskUrl()}/admin/bookings`;
}
