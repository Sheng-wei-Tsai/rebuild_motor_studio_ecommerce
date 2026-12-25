import { bookingRef, brandName, serviceName, slotLabel, STATUS_LABELS } from "@/lib/booking";
import type { AdminBooking } from "@/lib/booking/store";
import { shopInfo } from "@/lib/data";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "medium", timeStyle: "short" }) : "－");

/** Everything held about one customer, as plain text they can read on any phone. The file name says nothing about them. */
export function customerFile(visits: AdminBooking[]) {
  const lines = [
    `${shopInfo.nameCn}　預約紀錄副本`,
    `製作時間：${when(new Date().toISOString())}`,
    `共 ${visits.length} 筆，依預約日期由新到舊`,
    ...visits.flatMap((v) => [
      "",
      `【${bookingRef(v.id)}】${v.date.slice(0, 4)}/${slotLabel(v.date, v.time)}　${STATUS_LABELS[v.status]}`,
      `稱呼：${v.name}`,
      `電話：${v.phone}`,
      `車子：${brandName(v.brandId)} ${v.model}`,
      `服務：${serviceName(v.serviceId)}`,
      `備註：${v.note || "－"}`,
      `送出：${when(v.createdAt)}`,
      `門市確認：${when(v.confirmedAt)}`,
      `結案：${when(v.closedAt)}`,
      `同意告知：${when(v.consentedAt)}（版本 ${v.consentVersion}）`,
    ]),
    "",
    `要更正或刪除，請致電 ${shopInfo.phone}。`,
    "",
  ];
  return { filename: `${bookingRef(visits[0].id)}.txt`, text: lines.join("\r\n") };
}
