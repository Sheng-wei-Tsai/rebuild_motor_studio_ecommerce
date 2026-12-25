// Dates and calendar files for /care. Runs in the browser and on the server; nothing here is stored.
import { shopInfo } from "@/lib/data";
import type { Channel } from "@/lib/marketing/utm";

export type CareId = "maintenance" | "emission-test" | "rain" | "trip";
export type CareItem = { id: CareId; name: string; short: string; service: string; why: string };

export const CARE_ITEMS: CareItem[] = [
  { id: "maintenance", name: "下次保養、換機油", short: "保養", service: "maintenance", why: "照手冊或上次保養貼紙寫的里程，推算大約哪一天會到。" },
  { id: "emission-test", name: "排氣定檢", short: "定檢", service: "emission-test", why: "出廠滿 5 年的燃油機車，每年在行照發照月份的前後一個月內驗一次。" },
  { id: "rain", name: "梅雨季前看煞車和輪胎", short: "雨季前檢查", service: "maintenance", why: "五、六月是梅雨季。四月先看煞車和胎紋，下雨時比較安心。" },
  { id: "trip", name: "長途出門前檢查", short: "出門前檢查", service: "maintenance", why: "出發前一週檢查，需要換零件也還來得及。" },
];
export const careItem = (id: unknown) => CARE_ITEMS.find((i) => i.id === id);

/** The rule quoted on the page. Checked 2026-12-25. */
export const EMISSION_RULE = "https://oaout.moenv.gov.tw/law/LawContent.aspx?id=GL005183";
export const MAX_DAYS = 730;
export const MAX_KM = 999_999;
export const MAX_WEEKLY_KM = 5_000;

const DAY = 86_400_000;
const parse = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const format = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => format(parse(iso) + days * DAY);
export const isDate = (iso: unknown): iso is string =>
  typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(parse(iso)) && format(parse(iso)) === iso;
export const isClosed = (iso: string) => new Date(parse(iso)).getUTCDay() === 0;
/** The shop is closed on Sundays, so a suggested day moves to Monday. */
const openDay = (iso: string) => (isClosed(iso) ? addDays(iso, 1) : iso);

export const inRange = (iso: unknown, today: string): iso is string => isDate(iso) && iso > today && iso <= addDays(today, MAX_DAYS);

/** The day the rider reaches `next` km at their own weekly pace. An estimate, never a service interval of ours. */
export function dayForMileage(now: number, next: number, weekly: number, today: string): { date: string } | { error: string } {
  if (![now, next, weekly].every(Number.isInteger) || now < 0 || next > MAX_KM) return { error: "里程請填 0 到 999,999 的整數。" };
  if (weekly < 1 || weekly > MAX_WEEKLY_KM) return { error: "每週里程請填 1 到 5,000 的整數。" };
  if (next <= now) return { error: "下次保養的里程要比現在大。已經超過的話，現在就可以約。" };
  const days = Math.floor(((next - now) / weekly) * 7);
  if (days > MAX_DAYS) return { error: "算出來超過兩年，請再看一下數字，或直接選日期。" };
  return { date: openDay(addDays(today, Math.max(1, days))) };
}

/** The inspection window around the month on the registration: this one, or the next if it is over or done. */
export function emissionWindow(month: number, today: string, done = false): { from: string; to: string } {
  const year = Number(today.slice(0, 4));
  const windows = [-1, 0, 1, 2].map((n) => ({
    from: format(Date.UTC(year + n, month - 2, 1)),
    to: format(Date.UTC(year + n, month + 1, 0)),
  }));
  const open = windows.findIndex((w) => w.to >= today);
  return windows[done && windows[open].from <= today ? open + 1 : open];
}

export const emissionDay = (w: { from: string }, today: string) => openDay(w.from > today ? w.from : addDays(today, 1));

export function rainDay(today: string) {
  const year = Number(today.slice(0, 4));
  const day = openDay(`${year}-04-15`);
  return day > today ? day : openDay(`${year + 1}-04-15`);
}

/** A week before leaving, or tomorrow when that has passed. */
export function tripDay(leave: string, today: string) {
  const day = openDay(addDays(leave, -7));
  return day > today ? day : openDay(addDays(today, 1));
}

export function defaultCareDay(id: CareId, today: string) {
  return id === "rain" ? rainDay(today) : openDay(addDays(today, 30));
}

// ---------------------------------------------------------------------------
// Calendar event
// ---------------------------------------------------------------------------

export type CareEvent = { english?: boolean; item: CareItem; date: string; base: string; channel: Channel };
const START = "10:00";
const END = "10:30";

const bookingLink = ({ item, base, channel, english }: CareEvent) => `${base}${english ? "/en" : ""}/booking?service=${item.service}&utm_source=${channel}`;
const eventNames = {maintenance:"Scooter maintenance", "emission-test":"Emissions test", rain:"Brakes and tyres", trip:"Pre-trip check"};
const eventText = (e: CareEvent) => e.english ? {
  title: eventNames[e.item.id] + " – Haofada Motor Studio",
  details: ["Personal reminder only. No appointment has been booked.", bookingLink(e), shopInfo.phone].join("\n"),
  place: shopInfo.addressEn,
} : ({
  title: `機車${e.item.short}：${shopInfo.nameCn}`,
  details: [`${e.item.name}。這是你自己設的提醒，還沒有預約。`, `預約：${bookingLink(e)}`, `電話：${shopInfo.phone}`].join("\n"),
  place: `${shopInfo.nameCn} ${shopInfo.addressCn}`,
});
const stamp = (date: string, time: string) => `${date.replaceAll("-", "")}T${time.replace(":", "")}00`;

const escapeText = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** RFC 5545 3.1: at most 75 octets a line, never splitting a character. */
function fold(line: string) {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const length = encoder.encode(char).length;
    if (size + length > 75) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += length;
  }
  return [...out, current].join("\r\n");
}

export function careIcs(e: CareEvent, now: Date): string {
  const { title, details, place } = eventText(e);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//Haofada Motor Studio//Care reminder//${e.english ? "EN" : "ZH-TW"}`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE", "TZID:Asia/Taipei",
    "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0800", "TZOFFSETTO:+0800", "TZNAME:CST", "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:care-${e.item.id}-${e.date}@haofada`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;TZID=Asia/Taipei:${stamp(e.date, START)}`,
    `DTEND;TZID=Asia/Taipei:${stamp(e.date, END)}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(details)}`,
    `LOCATION:${escapeText(place)}`,
    `URL:${bookingLink(e)}`,
    "TRANSP:TRANSPARENT",
    ...["-P1D", "PT0S"].flatMap((trigger) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(title)}`, `TRIGGER:${trigger}`, "END:VALARM"]),
    "END:VEVENT", "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export function googleCalendarUrl(e: CareEvent): string {
  const { title, details, place } = eventText(e);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE", text: title, dates: `${stamp(e.date, START)}/${stamp(e.date, END)}`, ctz: "Asia/Taipei", details, location: place,
  })}`;
}
