import { createHmac, timingSafeEqual } from "node:crypto";
import { cleanBike, cleanText } from "@/lib/check/options";
import { shopInfo } from "@/lib/data";
import { photoDigest } from "@/lib/journal/blobs";
import { signedJpeg } from "@/lib/journal/photo-jpeg";
import { sourceLabel, type JournalDraft } from "@/lib/journal/types";

// ---------------------------------------------------------------------------
// Signature + identity
// ---------------------------------------------------------------------------

/** Verifies `x-line-signature` (base64 HMAC-SHA256 of the raw body). */
export function verifyLineSignature(
  rawBody: string,
  signature: string | null | undefined,
  channelSecret: string,
): boolean {
  if (!signature || !channelSecret) return false;
  const expected = createHmac("sha256", channelSecret).update(rawBody, "utf8").digest();
  let given: Buffer;
  try {
    given = Buffer.from(signature, "base64");
  } catch {
    return false;
  }
  // Reject non-canonical base64 (e.g. trailing junk silently ignored by the decoder).
  if (given.toString("base64") !== signature.trim()) return false;
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

export function ownerLineUserIds(): string[] {
  return (process.env.LINE_OWNER_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isOwnerLineUser(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return ownerLineUserIds().includes(userId);
}

export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

// ---------------------------------------------------------------------------
// Messaging API transport (injectable for tests)
// ---------------------------------------------------------------------------

export type LineTransport = (url: string, init: RequestInit) => Promise<Response>;

export type LineMessage = Record<string, unknown>;

export type LineApiOptions = {
  transport?: LineTransport;
  accessToken?: string;
};

const API = "https://api.line.me/v2/bot";
const DATA_API = "https://api-data.line.me/v2/bot";

function token(options: LineApiOptions) {
  return options.accessToken ?? process.env.LINE_CHANNEL_ACCESS_TOKEN ?? "";
}

export type LineSendResult = { ok: boolean; status: number; skipped?: boolean };

async function postJson(path: string, body: unknown, options: LineApiOptions): Promise<LineSendResult> {
  const accessToken = token(options);
  if (!accessToken) return { ok: false, status: 0, skipped: true };
  const transport = options.transport ?? fetch;
  const res = await transport(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, status: res.status };
}

export function replyLineMessage(replyToken: string, messages: LineMessage[], options: LineApiOptions = {}) {
  return postJson("/message/reply", { replyToken, messages: messages.slice(0, 5) }, options);
}

export function pushLineMessage(to: string, messages: LineMessage[], options: LineApiOptions = {}) {
  return postJson("/message/push", { to, messages: messages.slice(0, 5) }, options);
}

/** The "typing" dots, for the few seconds a post to Instagram takes. One-to-one chats only. Never throws. */
export async function showWorking(userId: string, seconds: 5 | 10 | 20 | 30, options: LineApiOptions = {}): Promise<void> {
  await postJson("/chat/loading/start", { chatId: userId, loadingSeconds: seconds }, options).catch(() => null);
}

/** Pushes to every configured owner. True when at least one got it. Never throws. */
export async function notifyOwners(messages: LineMessage[], transport: LineTransport = quickFetch): Promise<boolean> {
  if (!process.env.LINE_CHANNEL_ACCESS_TOKEN) return false;
  const sent = await Promise.all(ownerLineUserIds().map((to) => pushLineMessage(to, messages, { transport }).then((r) => r.ok, () => false)));
  return sent.includes(true);
}
const quickFetch: LineTransport = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(8000) });

export async function fetchLineMessageContent(
  messageId: string,
  options: LineApiOptions = {},
): Promise<{ data: Buffer; mimeType: string }> {
  const accessToken = token(options);
  if (!accessToken) throw new Error("LINE_CHANNEL_ACCESS_TOKEN is not configured");
  if (!/^[0-9A-Za-z_-]{1,64}$/.test(messageId)) throw new Error("invalid LINE message id");
  const transport = options.transport ?? fetch;
  const res = await transport(`${DATA_API}/message/${messageId}/content`, {
    method: "GET",
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`LINE content download failed (${res.status})`);
  const length = Number(res.headers.get("content-length") ?? "0");
  if (length > 10 * 1024 * 1024) throw new Error("LINE image exceeds 10 MB");
  const data = Buffer.from(await res.arrayBuffer());
  return { data, mimeType: res.headers.get("content-type") ?? "image/jpeg" };
}

// ---------------------------------------------------------------------------
// Message builders
// ---------------------------------------------------------------------------

export const text = (value: string): LineMessage => ({ type: "text", text: value.slice(0, 5000) });

function absolute(url: string, base: string) {
  if (/^https?:\/\//.test(url)) return url;
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}

function clip(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function postbackButton(label: string, action: string, draftId: string, style: "primary" | "secondary" | "link", color?: string, seen?: string) {
  return {
    type: "button",
    style,
    height: "sm",
    ...(color ? { color } : {}),
    action: {
      type: "postback",
      label,
      data: `action=${action}&draftId=${encodeURIComponent(draftId)}${seen ? `&seen=${seen}` : ""}`,
      displayText: label,
    },
  };
}

/** Rows of three square photos, so plates and faces can be checked without leaving LINE. */
export function photoGrid(photos: { id: string; publicUrl: string }[], base: string, max: number) {
  const urls = photos.map((p) => absolute(signedJpeg(p), base)).filter((u) => u.startsWith("https://")).slice(0, max);
  const rows = [];
  for (let i = 0; i < urls.length; i += 3)
    rows.push({
      type: "box",
      layout: "horizontal",
      spacing: "2px",
      contents: [0, 1, 2].map((n) =>
        urls[i + n] ? { type: "image", url: urls[i + n], aspectRatio: "1:1", aspectMode: "cover", size: "full", flex: 1 } : { type: "box", layout: "vertical", contents: [], flex: 1 },
      ),
    });
  return rows;
}

/** LINE Flex bubble previewing a journal draft with one-tap actions. */
export function buildDraftPreviewFlex(draft: JournalDraft, base: string = siteUrl(), options: { instagram?: boolean } = {}): LineMessage {
  const seen = photoDigest(draft.photos);
  const more = photoGrid(draft.photos.slice(1), base, 9);
  const photoCount = draft.photos.length;
  const cover = draft.photos[0] ? absolute(signedJpeg(draft.photos[0]), base) : null;
  const title = draft.title || "（尚未產生標題）";
  const igSnippet = clip(draft.igCaption.replace(/\s+/g, " "), 90);
  const row = (label: string, value: string) => ({
    type: "box",
    layout: "baseline",
    spacing: "sm",
    contents: [
      { type: "text", text: label, size: "xs", color: "#8a8d93", flex: 2 },
      { type: "text", text: value || "—", size: "xs", color: "#101113", flex: 5, wrap: true },
    ],
  });
  const bubble: Record<string, unknown> = {
    type: "bubble",
    size: "mega",
    ...(cover && cover.startsWith("https://")
      ? {
          hero: {
            type: "image",
            url: cover,
            size: "full",
            aspectRatio: "20:13",
            aspectMode: "cover",
          },
        }
      : {}),
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: "#101113",
      paddingAll: "14px",
      contents: [
        { type: "text", text: "維修日誌草稿預覽", color: "#ffffff", weight: "bold", size: "md" },
        { type: "text", text: "HAOFADA MOTOR STUDIO", color: "#df161c", size: "xxs", weight: "bold" },
      ],
    },
    body: {
      type: "box",
      layout: "vertical",
      spacing: "md",
      contents: [
        { type: "text", text: clip(title, 80), weight: "bold", size: "md", wrap: true, color: "#101113" },
        {
          type: "box",
          layout: "vertical",
          spacing: "xs",
          contents: [
            row("照片", `${photoCount} 張（已清除 GPS）`),
            row("日期", draft.batchDate),
            row("來源", sourceLabel(draft.source)),
            row("車款", draft.bikeModel),
            row("項目", draft.serviceTags.join("、")),
            ...(draft.genuineParts.length ? [row("原廠零件", clip(draft.genuineParts.map((p) => (p.partNo ? `${p.name}（${p.partNo}）` : p.name)).join("、"), 200))] : []),
            ...(draft.manualRef ? [row("依手冊", draft.manualRef.title)] : []),
          ],
        },
        ...(more.length ? [{ type: "box", layout: "vertical", spacing: "2px", contents: more }] : []),
        { type: "separator" },
        { type: "text", text: clip(draft.summary || "（尚無摘要）", 160), size: "sm", wrap: true, color: "#25262a" },
        { type: "text", text: `IG：${igSnippet || "—"}`, size: "xs", wrap: true, color: "#55585d" },
        {
          type: "text",
          text: "⚠️ 發布前請確認照片未露出客人車牌與人臉",
          size: "xs",
          wrap: true,
          color: "#df161c",
          weight: "bold",
        },
      ],
    },
    footer: {
      type: "box",
      layout: "vertical",
      spacing: "sm",
      contents: [
        postbackButton("✅ 發布到官網", "publish_web", draft.id, "primary", "#df161c", seen),
        ...(options.instagram ? [postbackButton("📣 發布官網，也發 IG", "publish_all", draft.id, "primary", "#101113", seen)] : []),
        ...(draft.source === "album" || draft.source === "shortcut" ? [postbackButton("✍️ 用 LINE 補一句說明", "adopt", draft.id, "secondary")] : []),
        postbackButton("✏️ 重新整理文案", "regenerate", draft.id, "secondary"),
        postbackButton("🗑️ 取消草稿", "cancel", draft.id, "link"),
        {
          type: "button",
          style: "link",
          height: "sm",
          action: { type: "uri", label: "在後台編輯", uri: `${base}/admin/journal?draft=${encodeURIComponent(draft.id)}` },
        },
      ],
    },
  };
  return {
    type: "flex",
    altText: clip(`維修日誌草稿：${title}（${photoCount} 張照片）`, 400),
    contents: bubble,
  };
}

/**
 * Thank-you card after a vehicle is picked up. Callers must send it only to
 * riders who follow the OA and opted in (docs/service-privacy.md). The review
 * button is optional and must never be tied to a reward.
 */
export function buildDeliveryThanksFlex(input: {
  bikeModel: string;
  workSummary: string;
  nextCheckNote?: string;
  reviewUrl?: string;
}): LineMessage {
  const bike = cleanBike(input.bikeModel) || "您的愛車";
  const next = cleanText(input.nextCheckNote ?? "", 120);
  const reviewUrl = input.reviewUrl?.trim() ?? "";
  const canReview = URL.canParse(reviewUrl) && new URL(reviewUrl).protocol === "https:" && reviewUrl.length <= 1000;
  const block = (label: string, value: string) => ({
    type: "box",
    layout: "vertical",
    spacing: "xs",
    contents: [
      { type: "text", text: label, size: "xs", color: "#6b6e74", weight: "bold" },
      { type: "text", text: value, size: "sm", color: "#101113", wrap: true },
    ],
  });
  return {
    type: "flex",
    altText: clip(`好發達車業：${bike} 已交車，謝謝您。`, 400),
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#101113",
        paddingAll: "14px",
        contents: [
          { type: "text", text: "交車完成，謝謝您", color: "#ffffff", weight: "bold", size: "md" },
          { type: "text", text: "HAOFADA MOTOR STUDIO", color: "#df161c", size: "xxs", weight: "bold" },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "lg",
        contents: [
          { type: "text", text: bike, weight: "bold", size: "lg", color: "#101113", wrap: true },
          block("今日服務", cleanText(input.workSummary, 200) || "服務內容請見門市工單"),
          ...(next ? [block("下次建議檢查", next)] : []),
          { type: "separator" },
          { type: "text", text: `騎起來有任何不對勁，請直接來電 ${shopInfo.phone}。`, size: "xs", color: "#55585d", wrap: true },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          { type: "button", style: "secondary", height: "sm", action: { type: "uri", label: "致電門市", uri: shopInfo.telHref } },
          ...(canReview
            ? [
                {
                  type: "button",
                  style: "link",
                  height: "sm",
                  adjustMode: "shrink-to-fit",
                  action: { type: "uri", label: "如果滿意，幫師傅留個 Google 評論 ⭐", uri: reviewUrl },
                },
              ]
            : []),
        ],
      },
    },
  };
}

export function riderQuickReply(base: string = siteUrl()) {
  const link = (label: string, path: string) => ({
    type: "action",
    action: { type: "uri", label, uri: `${base}${path}` },
  });
  return {
    items: [
      link("預約進廠", "/booking"),
      link("車況快篩", "/check"),
      link("維修日誌", "/journal"),
      link("門市聯絡", "/contact"),
    ],
  };
}
