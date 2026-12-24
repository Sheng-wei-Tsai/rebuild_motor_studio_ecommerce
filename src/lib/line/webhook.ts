// LINE OA webhook: signature check -> per-event dedupe -> dispatch.
// Owner (LINE_OWNER_USER_IDS) photos/notes become journal drafts; every other
// follower is a rider and only ever gets guidance links.

import { getBookingStore } from "@/lib/booking/store";
import { ImagePrivacyError } from "@/lib/journal/exif";
import {
  appendNoteAndGeneratePreview,
  addPhotoToDraft,
  cancelDraft,
  getActiveDraftForOwner,
  getDraft,
  getOrCreateTodayDraft,
  markLineUnfollowed,
  publishDraft,
  recordWebhookEventOnce,
  regenerateDraftCopy,
  upsertLineBinding,
} from "@/lib/journal/store";
import { JournalError, type JournalDraft } from "@/lib/journal/types";
import { bookingActionReply, LINE_BOOKING_ACTIONS } from "@/lib/line/booking-messages";
import {
  buildDraftPreviewFlex,
  fetchLineMessageContent,
  isOwnerLineUser,
  replyLineMessage,
  riderQuickReply,
  siteUrl,
  text,
  verifyLineSignature,
  type LineMessage,
  type LineTransport,
} from "@/lib/line/client";

type LineSource = { type: string; userId?: string };
type LineEvent = {
  type: string;
  webhookEventId?: string;
  replyToken?: string;
  source?: LineSource;
  message?: {
    id: string;
    type: string;
    text?: string;
    imageSet?: { id: string; index: number; total: number };
  };
  postback?: { data: string };
};

export type WebhookDeps = { transport?: LineTransport };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const ownerRefFor = (userId: string) => `line:${userId}`;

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

  let processed = 0;
  let duplicates = 0;
  for (const event of events) {
    const id = event.webhookEventId;
    if (id) {
      const fresh = await recordWebhookEventOnce({
        webhookEventId: id,
        type: event.type,
        sourceUserId: event.source?.userId ?? null,
      });
      if (!fresh) {
        duplicates++;
        continue;
      }
    }
    try {
      await handleEvent(event, deps);
      processed++;
    } catch (error) {
      // Never log request bodies or user ids (docs/service-privacy.md).
      console.error("line webhook event failed:", event.type, error instanceof Error ? error.name : "error");
    }
  }
  // LINE retries on non-2xx; a verified delivery is always acknowledged.
  return json({ ok: true, processed, duplicates });
}

async function handleEvent(event: LineEvent, deps: WebhookDeps) {
  const userId = event.source?.userId;
  const reply = async (messages: LineMessage[]) => {
    if (event.replyToken) await replyLineMessage(event.replyToken, messages, { transport: deps.transport });
  };
  const base = siteUrl();

  if (event.type === "follow" && userId) {
    await upsertLineBinding({ lineUserId: userId });
    await reply([
      {
        ...text(
          "歡迎加入好發達車業 LINE！\n天母在地機車行，保養・維修・排氣定檢。\n\n預約進廠、看維修日誌或聯絡門市，請點下方選單。\n保養提醒與優惠訊息預設關閉，不會主動推播。",
        ),
        quickReply: riderQuickReply(base),
      },
    ]);
    return;
  }
  if (event.type === "unfollow" && userId) {
    await markLineUnfollowed(userId);
    return;
  }

  const owner = isOwnerLineUser(userId);

  if (event.type === "message" && event.message) {
    const msg = event.message;
    const body = (msg.text ?? "").trim();
    if (msg.type === "text" && /^(我的ID|我的id|myid)$/i.test(body)) {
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
    const ownerRef = ownerRefFor(userId);
    if (msg.type === "image") {
      await handleOwnerImage(event, ownerRef, deps, reply);
      return;
    }
    if (msg.type === "text") {
      await handleOwnerText(body, ownerRef, reply, base);
      return;
    }
    await reply([text("目前只支援照片與文字。可傳施工照片、輸入一句說明，或回覆「預覽」。")]);
    return;
  }

  if (event.type === "postback" && event.postback) {
    if (!owner || !userId) {
      await reply([text("此操作僅限店家帳號。")]);
      return;
    }
    await handleOwnerPostback(event.postback.data, reply, base);
  }
}

async function handleOwnerImage(
  event: LineEvent,
  ownerRef: string,
  deps: WebhookDeps,
  reply: (m: LineMessage[]) => Promise<void>,
) {
  const msg = event.message!;
  const set = msg.imageSet;
  const isLastOfSet = !set || set.index >= set.total;
  try {
    const content = await fetchLineMessageContent(msg.id, { transport: deps.transport });
    const draft = await getOrCreateTodayDraft({ source: "line", ownerRef });
    const { draft: next } = await addPhotoToDraft(draft.id, content);
    if (isLastOfSet)
      await reply([
        text(
          `已收第 ${next.photos.length} 張（已清除 GPS 定位）。可繼續傳照、輸入一句施工說明，或回覆「預覽」產生文章卡片。`,
        ),
      ]);
  } catch (error) {
    const reason =
      error instanceof ImagePrivacyError || error instanceof JournalError ? error.message : "照片下載失敗，請再傳一次。";
    await reply([text(`這張照片沒有收進草稿：${reason}`)]);
  }
}

function previewMessages(draft: JournalDraft, base: string, lead?: string): LineMessage[] {
  const out: LineMessage[] = [];
  if (lead) out.push(text(lead));
  out.push(buildDraftPreviewFlex(draft, base));
  return out;
}

async function handleOwnerText(
  body: string,
  ownerRef: string,
  reply: (m: LineMessage[]) => Promise<void>,
  base: string,
) {
  const active = await getActiveDraftForOwner(ownerRef);
  if (/^(說明|help|指令)$/i.test(body)) {
    await reply([
      text(
        "店家指令：\n・傳照片：加入今天的草稿（自動清除 GPS）\n・輸入一句施工說明：產生文章與 IG 文案\n・預覽／整理：重新產生預覽卡片\n・發布：發布最新預覽到官網\n・取消：取消目前草稿\n・我的ID：顯示你的 LINE userId",
      ),
    ]);
    return;
  }
  if (/^(預覽|整理)$/.test(body)) {
    if (!active) {
      await reply([text("目前沒有收集中的草稿，先傳施工照片吧。")]);
      return;
    }
    const draft = await appendNoteAndGeneratePreview(active.id);
    await reply(previewMessages(draft, base));
    return;
  }
  if (body === "發布") {
    if (!active || active.status !== "preview_ready") {
      await reply([text("沒有可發布的預覽。請先回覆「預覽」確認文章卡片。")]);
      return;
    }
    await replyPublished(await safe(() => publishDraft(active.id, { confirmPrivacy: true })), reply, base, false);
    return;
  }
  if (body === "取消") {
    if (!active) {
      await reply([text("目前沒有進行中的草稿。")]);
      return;
    }
    await cancelDraft(active.id);
    await reply([text(`已取消 ${active.batchDate} 的草稿（${active.photos.length} 張照片不會公開）。`)]);
    return;
  }
  const draft = active ?? (await getOrCreateTodayDraft({ source: "line", ownerRef }));
  const next = await appendNoteAndGeneratePreview(draft.id, body);
  await reply(
    previewMessages(
      next,
      base,
      next.photos.length === 0 ? "已記下施工說明。接著傳施工照片，完成後回覆「預覽」。" : undefined,
    ),
  );
}

async function safe(fn: () => Promise<JournalDraft>): Promise<JournalDraft | string> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof JournalError) return error.message;
    throw error;
  }
}

async function replyPublished(
  result: JournalDraft | string,
  reply: (m: LineMessage[]) => Promise<void>,
  base: string,
  ig: boolean,
) {
  if (typeof result === "string") {
    await reply([text(`無法發布：${result}`)]);
    return;
  }
  const url = `${base}/journal/${result.slug}`;
  await reply([
    text(
      ig
        ? `✅ 官網已上線：\n${url}\n\n📣 IG 已排入待發布。Stage C 連結 Instagram 權杖後會自動發布；在那之前可到後台一鍵複製 IG 文案。`
        : `✅ 已發布到官網：\n${url}`,
    ),
  ]);
}

/** Never throws: this delivery will not be retried, so the shop must hear about a failure. */
async function handleBookingPostback(params: URLSearchParams, base: string): Promise<string> {
  const action = LINE_BOOKING_ACTIONS[params.get("action")!];
  const id = params.get("id") ?? "";
  const rev = Number(params.get("rev"));
  if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isInteger(rev)) return "找不到這筆預約，可能已清除。";
  try {
    const store = getBookingStore();
    if (store) return bookingActionReply(await store.act(id, rev, action), action, base);
  } catch {
    console.error("booking postback failed");
  }
  return `這次操作沒有完成，請稍後再按一次，或到後台處理：\n${base}/admin/bookings`;
}

async function handleOwnerPostback(data: string, reply: (m: LineMessage[]) => Promise<void>, base: string) {
  const params = new URLSearchParams(data);
  const action = params.get("action") ?? "";
  if (Object.hasOwn(LINE_BOOKING_ACTIONS, action)) {
    await reply([text(await handleBookingPostback(params, base))]);
    return;
  }
  const draftId = params.get("draftId") ?? "";
  const draft = draftId ? await getDraft(draftId) : null;
  if (!draft) {
    await reply([text("找不到這份草稿，可能已被刪除。")]);
    return;
  }
  switch (action) {
    case "publish_web":
      await replyPublished(await safe(() => publishDraft(draft.id, { confirmPrivacy: true })), reply, base, false);
      return;
    case "publish_all":
      await replyPublished(
        await safe(() => publishDraft(draft.id, { confirmPrivacy: true, scheduleInstagram: true })),
        reply,
        base,
        true,
      );
      return;
    case "regenerate": {
      const result = await safe(() => regenerateDraftCopy(draft.id));
      await reply(typeof result === "string" ? [text(result)] : previewMessages(result, base, "已重新整理文案："));
      return;
    }
    case "preview": {
      const result = await safe(() => appendNoteAndGeneratePreview(draft.id));
      await reply(typeof result === "string" ? [text(result)] : previewMessages(result, base));
      return;
    }
    case "cancel": {
      const result = await safe(() => cancelDraft(draft.id));
      await reply([
        text(typeof result === "string" ? result : `已取消草稿（${result.photos.length} 張照片不會公開）。`),
      ]);
      return;
    }
    default:
      await reply([text("未知的操作。")]);
  }
}
