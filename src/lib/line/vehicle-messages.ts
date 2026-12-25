// LINE cards for bikes. The preview shows exactly what was understood, what is
// missing and what the website will say instead, so nothing is a surprise.

import { deskUrl } from "@/lib/admin/config";
import { photoDigest } from "@/lib/journal/blobs";
import { photoGrid, siteUrl, text, type LineMessage } from "@/lib/line/client";
import { ASK_SHOP, factRows, KIND_NAME, priceText, STATUS_NAME, vehiclePath, type Vehicle } from "@/lib/vehicles/types";

const line = (value: string, extra = {}) => ({ type: "text", text: value, size: "sm", wrap: true, color: "#101113", ...extra });
const cut = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

function button(label: string, data: Record<string, string>, style: string, color?: string) {
  return {
    type: "button", style, height: "sm", ...(color ? { color } : {}),
    action: { type: "postback", label, displayText: label, data: new URLSearchParams(data).toString() },
  };
}
const link = (label: string, uri: string) => ({ type: "button", style: "link", height: "sm", action: { type: "uri", label, uri } });

const header = (title: string) => ({
  type: "box", layout: "vertical", backgroundColor: "#101113", paddingAll: "14px",
  contents: [line(title, { color: "#ffffff", weight: "bold", size: "md" })],
});

function photoStrip(v: Vehicle, base: string) {
  const rows = photoGrid(v.photos, base, 9);
  return rows.length ? { hero: { type: "box", layout: "vertical", spacing: "2px", contents: rows } } : {};
}

export function buildVehiclePreview(v: Vehicle, options: { instagram: boolean; base?: string }): LineMessage {
  const base = options.base ?? siteUrl();
  const id = { id: v.id, seen: photoDigest(v.photos) };
  const facts = [{ label: "車名", value: v.name, asks: false }, ...factRows(v)];
  const row = ({ label, value, asks }: (typeof facts)[number]) => ({
    type: "box", layout: "baseline", spacing: "sm",
    contents: [
      line(label, { size: "xs", color: "#6b6e74", flex: 2 }),
      value ? line(value, { flex: 6, weight: "bold" })
        : line(label === "車名" ? "還沒有，上架前必填" : asks ? `沒寫，網站顯示「${ASK_SHOP}」` : "沒寫，網站不顯示", { flex: 6, color: label === "車名" ? "#c8173a" : "#6b6e74" }),
    ],
  });
  const ready = Boolean(v.name) && v.photos.length > 0;
  return {
    type: "flex",
    altText: cut(`${KIND_NAME[v.kind]}預覽：${v.name || "還沒有車名"}（${v.photos.length} 張照片）`, 400),
    contents: {
      type: "bubble", size: "mega", ...photoStrip(v, base),
      header: header(`${KIND_NAME[v.kind]}上架預覽`),
      body: {
        type: "box", layout: "vertical", spacing: "sm",
        contents: [
          ...facts.map(row),
          ...(v.note ? [line(`備註：${cut(v.note, 200)}`)] : []),
          line(v.photos.length ? `照片 ${v.photos.length} 張，已清除定位${v.photos.length > 9 ? "。這裡只顯示前 9 張，其他請到後台看" : ""}` : "還沒有照片，請直接傳照片", { size: "xs", color: v.photos.length ? "#55585d" : "#c8173a" }),
          ...(v.unresolved.length ? [line(`看不懂這些數字：${v.unresolved.join("、")}。請傳「價格 45000」或「里程 23000」告訴我。`, { color: "#c8173a", weight: "bold" })] : []),
          { type: "separator" },
          line("要修改，直接傳一句就好，例如「價格 42000」「里程 21000」「顏色 黑」。", { size: "xs", color: "#55585d" }),
          line("上架前請確認照片沒有拍到車牌與人臉。", { size: "xs", color: "#c8173a", weight: "bold" }),
        ],
      },
      footer: {
        type: "box", layout: "vertical", spacing: "sm",
        contents: [
          ...(ready ? [button("確認，上架到官網", { action: "v_publish", ...id }, "primary", "#c8173a")] : []),
          ...(ready && options.instagram ? [button("上架官網，也發 IG", { action: "v_publish_all", ...id }, "primary", "#101113")] : []),
          button("這是維修日誌，不是賣車", { action: "v_journal", id: v.id }, "link"),
          button("取消這台", { action: "v_cancel", id: v.id }, "link"),
          link("在後台編輯", `${deskUrl()}/admin/vehicles?id=${encodeURIComponent(v.id)}`),
        ],
      },
    },
  };
}

const actions = (v: Vehicle) =>
  v.status === "published" ? [button("已售出", { action: "v_sold", id: v.id }, "primary", "#101113"), button("下架", { action: "v_unlist", id: v.id }, "secondary")]
    : v.status === "draft" ? [button("看預覽", { action: "v_show", id: v.id }, "secondary")]
      : [button("重新上架", { action: "v_relist", id: v.id }, "secondary")];

/** The bikes on hand, each with its own buttons. LINE allows 12 in one message. */
export function buildVehicleList(list: Vehicle[], title = "目前的車"): LineMessage {
  return {
    type: "flex",
    altText: cut(`${title}：${list.map((v) => v.name || "還沒有車名").join("、")}`, 400),
    contents: {
      type: "carousel",
      contents: list.slice(0, 12).map((v) => ({
        type: "bubble", size: "micro",
        body: {
          type: "box", layout: "vertical", spacing: "sm",
          contents: [line(STATUS_NAME[v.status], { size: "xs", color: "#6b6e74" }), line(v.name || "還沒有車名", { weight: "bold", size: "md" }), line(`${KIND_NAME[v.kind]}　${priceText(v.priceTwd)}`, { size: "xs" })],
        },
        footer: { type: "box", layout: "vertical", spacing: "sm", contents: actions(v) },
      })),
    },
  };
}

/** After a change that is already live, with the way back one tap away. */
export function statusReply(v: Vehicle, base = siteUrl()): LineMessage {
  const said = v.status === "sold" ? "官網已改成「已售出」" : v.status === "unlisted" ? "已從官網下架" : "已重新上架";
  const undo = v.status === "published" ? [] : [{ type: "action", action: { type: "postback", label: "按錯了，復原", displayText: "按錯了，復原", data: `action=v_relist&id=${v.id}` } }];
  const instagram = v.igPermalink && v.status !== "published" ? `\nIG 貼文不會自動更改，需要的話請自己到 IG 編輯：\n${v.igPermalink}` : "";
  return {
    ...text(`「${v.name}」${said}。${v.status === "unlisted" ? "" : `\n${base}${vehiclePath(v)}`}${instagram}`),
    ...(undo.length ? { quickReply: { items: undo } } : {}),
  };
}

export function choices(message: string, items: [label: string, data: string][]): LineMessage {
  return { ...text(message), quickReply: { items: items.map(([label, data]) => ({ type: "action", action: { type: "postback", label, displayText: label, data } })) } };
}
/** Buttons that type the correction for the owner. */
export function saying(message: string, sentences: string[]): LineMessage {
  return { ...text(message), quickReply: { items: sentences.map((s) => ({ type: "action", action: { type: "message", label: cut(s, 20), text: s } })) } };
}
