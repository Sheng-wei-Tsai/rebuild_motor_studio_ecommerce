import { buildBookingSlots } from "./booking";
import { serviceTimes } from "./data";
import type { Member } from "./demo-line";
import type { Order } from "./orders";

const day = 86400000;
export function newCare(bike: { due: number; records: string[][] }) {
  const [a, b] = bike.records;
  const km = (row: string[]) => Number(row[2].replaceAll(",", ""));
  const date = (row: string[]) => Date.parse(row[0].replaceAll(".", "-"));
  const daily = Math.round(((km(a) - km(b)) * day) / (date(a) - date(b)));
  return {
    daily,
    due: bike.due,
    slot: null as string | null,
    order: null as string | null,
    version: 0,
    sent: 0,
    booked: 0,
    cancelled: 0,
    completed: 0,
  };
}

export function forecast(member: Member, i: number) {
  const { due, daily } = member.care[i];
  const remaining = due - member.mileage[i];
  const days = Math.max(0, Math.ceil(remaining / daily));
  return { remaining, days, soon: remaining <= 150 || days <= 7 };
}

export function appointmentSlots(now: number) {
  return buildBookingSlots(new Date(now + day), 3).flatMap((date) =>
    serviceTimes.map((time) => date.isoDate + " " + time),
  );
}

export function reserve(
  member: Member,
  input: { index: number; slot: string; version: number; action: string },
  now: number,
) {
  const { index, slot, version, action } = input;
  const c = member.care[index];
  if (!Number.isInteger(index) || !c || c.version !== version)
    return "預約已更新，請重新確認";
  if (action === "cancelSlot") {
    if (!c.slot || c.slot !== slot) return "找不到這筆預約";
    if (c.order) return "已報到並建立工單，請聯絡店家調整";
    c.slot = null;
    c.cancelled++;
  } else {
    if (action !== "reserve" || !member.linked) return "請先模擬綁定 LINE";
    if (
      c.slot ||
      !appointmentSlots(now).includes(slot) ||
      member.care.some((x) => x.slot === slot)
    )
      return "時段已變更，請重新選擇";
    c.slot = slot;
    c.booked++;
  }
  c.version++;
  return "";
}

export function resetAfterOil(member: Member, order: Order) {
  if (order.stage !== "done" || !order.approved.some((item) => item.part === 0))
    return;
  const i = order.bike;
  const c = member.care[i];
  c.due = member.mileage[i] + 1000;
  if (c.slot) c.completed++;
  c.slot = null;
  c.order = null;
  c.version++;
  member.notified[i] = false;
  member.inbox = member.inbox.filter((msg) => msg.bike !== i);
}

export const flowSteps = ["提醒", "預約", "工單", "領料", "交車", "新週期"];
// Where one bike sits in reminder → booking → order → pick → delivery → new cycle.
export function careFlow(member: Member, orders: Order[], i: number) {
  const c = member.care[i];
  const order = orders.find((o) => o.id === c.order);
  if (order) {
    if (order.stage === "ready") return 4;
    if (
      ["working", "extra"].includes(order.stage) ||
      Object.values(order.picked ?? {}).some((n) => n > 0)
    )
      return 3;
    return 2;
  }
  if (c.slot) return 1;
  if (member.notified[i]) return 0;
  return c.completed > 0 ? 5 : -1;
}
