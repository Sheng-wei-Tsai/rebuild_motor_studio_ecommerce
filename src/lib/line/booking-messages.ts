// Booking notices for the shop's LINE. They show the slot, service and brand
// picked from lists, never anything the customer typed (docs/service-privacy.md).

import { deskUrl } from "@/lib/admin/config";
import { bookingRef, brandName, serviceName, slotLabel, type CustomerBooking } from "@/lib/booking";
import type { ChangeResult, OwnerAction } from "@/lib/booking/store";
import type { LineMessage } from "@/lib/line/client";

/** LINE offers only these two; the rest of the actions stay in the console. */
export const LINE_BOOKING_ACTIONS: Record<string, OwnerAction> = {
  booking_confirm: "confirm",
  booking_reschedule: "request_reschedule",
};

const describe = (b: CustomerBooking) => `${slotLabel(b.date, b.time)} · ${serviceName(b.serviceId)} · ${brandName(b.brandId)}（${bookingRef(b.id)}）`;

export function buildBookingNotice(b: CustomerBooking, base = deskUrl()): LineMessage {
  const title = b.status === "cancelled" ? "客人取消預約" : b.rev > 1 ? "客人改期，待確認" : "新的預約需求，待確認";
  const line = (text: string, extra = {}) => ({ type: "text", text, size: "sm", wrap: true, color: "#101113", ...extra });
  const button = (label: string, action: string, style: string, color?: string) => ({
    type: "button", style, height: "sm", ...(color ? { color } : {}),
    action: { type: "postback", label, displayText: label, data: `action=${action}&id=${b.id}&rev=${b.rev}` },
  });
  return {
    type: "flex",
    altText: `${title}：${slotLabel(b.date, b.time)}`,
    contents: {
      type: "bubble",
      header: {
        type: "box", layout: "vertical", backgroundColor: "#101113", paddingAll: "14px",
        contents: [{ type: "text", text: title, color: "#ffffff", weight: "bold", size: "md" }],
      },
      body: {
        type: "box", layout: "vertical", spacing: "sm",
        contents: [
          line(slotLabel(b.date, b.time), { size: "lg", weight: "bold" }),
          line(`${serviceName(b.serviceId)} · ${brandName(b.brandId)}`),
          line(`編號 ${bookingRef(b.id)}`, { size: "xs", color: "#55585d" }),
          line("聯絡方式與備註請登入後台查看。", { size: "xs", color: "#55585d" }),
        ],
      },
      footer: {
        type: "box", layout: "vertical", spacing: "sm",
        contents: [
          ...(b.status === "pending" ? [button("確認", "booking_confirm", "primary", "#df161c"), button("需改期", "booking_reschedule", "secondary")] : []),
          { type: "button", style: "link", height: "sm", action: { type: "uri", label: "開啟預約後台", uri: `${base}/admin/bookings` } },
        ],
      },
    },
  };
}

/** Reply to the shop after a button press. */
export function bookingActionReply({ result, booking }: ChangeResult, action: OwnerAction, base = deskUrl()): string {
  if (!booking || result === "not_found") return "找不到這筆預約，可能已清除。";
  if (result === "stale") return `這是舊的按鈕，客人之後改過內容，沒有變更。目前是 ${describe(booking)}。請用最新通知或後台處理。`;
  if (result === "closed") return `這筆預約目前的狀態不能這樣操作，沒有變更：${describe(booking)}。請到後台查看。`;
  if (result === "unchanged") return `先前已處理過，沒有重複變更：${describe(booking)}。`;
  return action === "confirm"
    ? `已確認：${describe(booking)}。客人打開連結就會看到。`
    : `已標記需改期：${describe(booking)}。系統不會主動通知客人，請到後台查電話聯絡：\n${base}/admin/bookings`;
}
