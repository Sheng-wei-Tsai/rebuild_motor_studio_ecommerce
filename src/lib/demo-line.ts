import { forecast, newCare } from "./care";
export const bikes = [
  {
    name: "SYM JET SL+ 158",
    image: "/bikes/sym-jet-sl-158/360/0.webp",
    km: 12860,
    due: 13000,
    records: [
      ["2026.11.12", "更換機油・胎壓檢查", "12,000"],
      ["2026.09.09", "前煞車皮更換", "10,920"],
    ],
  },
  {
    name: "Vespa Sprint 150",
    image: "/bikes/vespa-sprint-150/main.png",
    km: 8230,
    due: 9000,
    records: [
      ["2026.10.18", "機油與濾芯更換", "8,000"],
      ["2026.06.03", "傳動系統保養", "7,010"],
    ],
  },
];
// Simulate the Messaging API push contract locally. Never include vehicle or identity data.
export function oilReminder(early = false) {
  return {
    to: "mock-recipient",
    messages: [
      {
        type: "text" as const,
        text: early
          ? "好發達提醒您，機油保養時間快到了，可提前預約。"
          : "好發達提醒您，有一項機油保養計畫已到期。請至我的車庫查看。",
      },
    ],
  };
}
export function newMember() {
  return {
    linked: false,
    reminder: false,
    mileage: bikes.map((b) => b.km),
    notified: bikes.map(() => false),
    care: bikes.map(newCare),
    inbox: [] as { bike: number; text: string }[],
  };
}
export type Member = ReturnType<typeof newMember>;
export type Action =
  | "bind"
  | "unbind"
  | "subscribe"
  | "stop"
  | "mileage"
  | "check";
export function applyEvent(
  member: Member,
  action: Action,
  index: number,
  km?: number,
) {
  if (!Number.isInteger(index) || !bikes[index]) return "找不到車輛";
  switch (action) {
    case "bind":
      member.linked = true;
      break;
    case "unbind":
      member.linked = member.reminder = false;
      member.inbox = [];
      // Clearing the chat does not reset a vehicle’s maintenance cycle.
      break;
    case "subscribe":
      if (!member.linked) return "請先綁定";
      member.reminder = true;
      break;
    case "stop":
      member.reminder = false;
      break;
    case "mileage":
      if (
        typeof km !== "number" ||
        !Number.isInteger(km) ||
        km < member.mileage[index] ||
        km > 999999
      )
        return "請輸入不低於目前里程的整數，最多六位";
      member.mileage[index] = km;
      break;
    case "check":
      break;
    default:
      return "不支援此操作";
  }
  let count = 0;
  if (member.linked && member.reminder) {
    bikes.forEach((_, i) => {
      const { soon, remaining } = forecast(member, i);
      const current = member.inbox.find((msg) => msg.bike === i);
      if (current) current.text = oilReminder(remaining > 0).messages[0].text;
      if (!current && soon && !member.care[i].slot) {
        // Rebinding restores the card without sending another notification.
        if (!member.notified[i]) {
          member.notified[i] = true;
          member.care[i].sent++;
          count++;
        }
        member.inbox.unshift({
          bike: i,
          text: oilReminder(remaining > 0).messages[0].text,
        });
      }
    });
  }
  if (count) return "已產生 LINE 模擬提醒";
  return action === "check" ? "沒有新的到期提醒" : "已更新";
}
