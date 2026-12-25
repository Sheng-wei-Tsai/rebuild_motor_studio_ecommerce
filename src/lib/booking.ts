// Booking rules shared by the browser form and the server. No secrets here.
import { cleanBike, cleanText, LIMITS } from "@/lib/check/options";
import { brands, services, serviceTimes, shopInfo } from "@/lib/data";

export type BookingSlot = {
  isoDate: string;
  label: string;
};
export type BookingDay = BookingSlot & {
  times: string[];
  /** Times that cannot be picked any more. They are still shown, as full. */
  full?: string[];
  /** Times with some places taken, and how many are left. */
  left?: Record<string, number>;
};
export type SlotLoad = { date: string; time: string; held: number };

/** Bikes the shop takes per time slot. Decided by the owner; this is the only place it is written. */
export const PLACES_PER_SLOT = 2;

export type BookingStatus = "pending" | "confirmed" | "reschedule_requested" | "cancelled" | "completed" | "no_show";

/** What the customer's private link may show. No name, phone, vehicle or note. */
export type CustomerBooking = {
  id: string;
  rev: number;
  status: BookingStatus;
  date: string;
  time: string;
  serviceId: string;
  brandId: string;
};

export const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "已收到，待門市確認",
  confirmed: "門市已確認",
  reschedule_requested: "門市請您改期",
  cancelled: "已取消",
  completed: "已完成",
  no_show: "未到店",
};

/** Changes whenever the notice in BookingForm changes in substance. The owner approves each version (lib/booking/config.ts). */
export const BOOKING_CONSENT_VERSION = "2026-12-booking-v2";

export type BookingInput = {
  serviceId: string;
  brandId: string;
  model: string;
  note: string;
  date: string;
  time: string;
  name: string;
  phone: string;
};
export type BookingFieldErrors = Partial<Record<keyof BookingInput | "consent", string>>;
export type BookingValidationResult = { ok: true; value: BookingInput } | { ok: false; fieldErrors: BookingFieldErrors };

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const pad = (value: number) => String(value).padStart(2, "0");

export const taipeiDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
export const slotStart = (date: string, time: string) => Date.parse(`${date}T${time}:00+08:00`);
export const bookingRef = (id: string) => `HFD-${id.slice(0, 6).toUpperCase()}`;
export const serviceName = (id: string) => services.find((s) => s.id === id)?.nameCn ?? "其他服務";
export const brandName = (id: string) => brands.find((b) => b.id === id)?.nameCn ?? "其他品牌";
export const slotLabel = (date: string, time: string) =>
  `${date.slice(5).replace("-", "/")}（${weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()]}）${time}`;

/** Service days in Taipei, Sundays skipped. */
export function buildBookingSlots(startDate = new Date(), count = 8): BookingSlot[] {
  const [year, month, day] = taipeiDay(startDate).split("-").map(Number);
  const cursor = new Date(Date.UTC(year, month - 1, day, 12));
  const slots: BookingSlot[] = [];

  while (slots.length < count) {
    const weekday = cursor.getUTCDay();
    if (weekday !== 0) {
      const isoDate = cursor.toISOString().slice(0, 10);
      slots.push({ isoDate, label: `${pad(cursor.getUTCMonth() + 1)}/${pad(cursor.getUTCDate())} ${weekdays[weekday]}` });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return slots;
}

const closingTime = (isoDate: string) =>
  (new Date(`${isoDate}T00:00:00Z`).getUTCDay() === 6 ? shopInfo.hoursSaturday : shopInfo.hoursWeekday).split("-")[1];

/** Days that still have a time to pick: not started yet, and before closing. */
export function bookingDays(now = new Date(), count = 8): BookingDay[] {
  return buildBookingSlots(now, count + 1)
    .map((slot) => ({
      ...slot,
      times: serviceTimes.filter((time) => time < closingTime(slot.isoDate) && slotStart(slot.isoDate, time) > now.getTime()),
    }))
    .filter((slot) => slot.times.length > 0)
    .slice(0, count);
}

/** bookingDays() with what is taken marked: full times move to `full`, and `left` counts down. */
export function openDays(load: SlotLoad[], now = new Date()): BookingDay[] {
  const held = new Map(load.map((l) => [`${l.date} ${l.time}`, l.held]));
  return bookingDays(now).map((day) => {
    const free = (time: string) => PLACES_PER_SLOT - (held.get(`${day.isoDate} ${time}`) ?? 0);
    return {
      ...day,
      times: day.times.filter((time) => free(time) > 0),
      full: day.times.filter((time) => free(time) <= 0),
      left: Object.fromEntries(day.times.filter((time) => free(time) > 0 && free(time) < PLACES_PER_SLOT).map((time) => [time, free(time)])),
    };
  });
}

/** Prefer the first day with room that is not already under way, so a morning choice is always on offer. */
export const defaultDay = (days: BookingDay[], now = new Date()) => {
  const free = days.filter((d) => d.times.length > 0);
  return free.find((d) => d.isoDate > taipeiDay(now)) ?? free[0] ?? days[0];
};

export function slotErrors(date: string, time: string, now = new Date()): BookingFieldErrors {
  const day = bookingDays(now).find((d) => d.isoDate === date);
  if (!day) return { date: "請選擇可預約的日期" };
  return day.times.includes(time) ? {} : { time: "這個時段不開放，請改選其他時段" };
}

type Raw = Record<string, unknown>;
const field = (raw: Raw, key: string) => (typeof raw[key] === "string" ? raw[key].normalize("NFKC").trim() : "");

/** Who the customer is. One rule for the booking form and for a correction by the shop. */
export function contactFields(raw: Raw) {
  const value = { name: cleanText(field(raw, "name"), 30), phone: field(raw, "phone") };
  const fieldErrors: BookingFieldErrors = {};
  if (value.name.length < 1) fieldErrors.name = "請填寫稱呼";
  const digits = value.phone.replace(/\D/g, "").length;
  if (!/^[0-9+\-\s()#]{8,24}$/.test(value.phone) || digits < 8 || digits > 15) fieldErrors.phone = "請填寫有效電話";
  return { value, fieldErrors };
}

/** The bike and the note, for the same two places. */
export function bikeFields(raw: Raw) {
  const value = { model: cleanBike(field(raw, "model")), note: cleanText(field(raw, "note"), LIMITS.bookingNote) };
  const fieldErrors: BookingFieldErrors = {};
  if (value.model.length < 2) fieldErrors.model = "請填寫車型或年份，不需要車牌";
  return { value, fieldErrors };
}

/** Accepts anything a client may send; returns only cleaned, known fields. */
export function validateBookingRequest(input: unknown, now = new Date()): BookingValidationResult {
  const raw = (input && typeof input === "object" ? input : {}) as Raw;
  const contact = contactFields(raw);
  const bike = bikeFields(raw);
  const value: BookingInput = {
    serviceId: field(raw, "serviceId"),
    brandId: field(raw, "brandId"),
    date: field(raw, "date"),
    time: field(raw, "time"),
    ...bike.value,
    ...contact.value,
  };
  const fieldErrors: BookingFieldErrors = {};

  if (!services.some((service) => service.id === value.serviceId)) fieldErrors.serviceId = "請選擇服務項目";
  if (value.brandId !== "other" && !brands.some((brand) => brand.id === value.brandId)) fieldErrors.brandId = "請選擇車輛品牌";
  Object.assign(fieldErrors, bike.fieldErrors, contact.fieldErrors);
  if (raw.consent !== true) fieldErrors.consent = "請先閱讀並同意個資蒐集告知";
  if (!value.date || !value.time) {
    if (!value.date) fieldErrors.date = "請選擇日期";
    if (!value.time) fieldErrors.time = "請選擇時段";
  } else Object.assign(fieldErrors, slotErrors(value.date, value.time, now));

  return Object.keys(fieldErrors).length > 0 ? { ok: false, fieldErrors } : { ok: true, value };
}
