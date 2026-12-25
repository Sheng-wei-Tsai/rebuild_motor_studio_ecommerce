import { afterEach, describe, expect, it, vi } from "vitest";
import { BOOKING_CONSENT_VERSION, bookingDays, buildBookingSlots, defaultDay, openDays, PLACES_PER_SLOT, validateBookingRequest } from "@/lib/booking";
import { bookingOpen } from "@/lib/booking/config";
import { hashBookingToken, isBookingToken, newBookingToken } from "@/lib/booking/token";

const DAY = 86_400_000;
/** Next given weekday (0 = Sunday) as a Taipei date, at least one day ahead of now. */
function nextWeekday(day: number) {
  for (let i = 1; ; i++) {
    const iso = new Date(Date.now() + 8 * 3_600_000 + i * DAY).toISOString().slice(0, 10);
    if (new Date(`${iso}T00:00:00Z`).getUTCDay() === day) return iso;
  }
}
const at = (iso: string, time: string) => new Date(`${iso}T${time}:00+08:00`);
const tuesday = nextWeekday(2);
const input = (patch: Record<string, unknown> = {}) => ({
  serviceId: "maintenance", brandId: "sym", model: "野狼 125", note: "", name: "測試", phone: "0900000000",
  date: tuesday, time: "10:00", consent: true, ...patch,
});
const check = (patch: Record<string, unknown> = {}, now = new Date()) => validateBookingRequest(input(patch), now);
const errors = (patch: Record<string, unknown>, now?: Date) => {
  const result = check(patch, now);
  return result.ok ? [] : Object.keys(result.fieldErrors);
};

describe("booking days", () => {
  it("still lists service days without Sundays for the care demo", () => {
    const slots = buildBookingSlots(at(tuesday, "09:00"), 8);
    expect(slots).toHaveLength(8);
    expect(slots[0].isoDate).toBe(tuesday);
    expect(slots.every((s) => new Date(`${s.isoDate}T00:00:00Z`).getUTCDay() !== 0)).toBe(true);
  });

  it("drops times that have started, and the whole day after the last one", () => {
    expect(bookingDays(at(tuesday, "13:30"))[0]).toMatchObject({ isoDate: tuesday, times: ["14:30", "16:00", "17:00"] });
    expect(bookingDays(at(tuesday, "17:00"))[0].isoDate).toBe(nextDay(tuesday));
  });

  it("never offers a Sunday or a Saturday time at or after closing", () => {
    const days = bookingDays(at(tuesday, "09:00"));
    const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
    expect(days.some((d) => weekday(d.isoDate) === 0)).toBe(false);
    const saturday = days.find((d) => weekday(d.isoDate) === 6)!;
    expect(saturday.times).toContain("16:00");
    expect(saturday.times).not.toContain("17:00");
  });

  it("takes two bikes per time, and keeps a full time on show as full", () => {
    expect(PLACES_PER_SLOT).toBe(2);
    const load = [{ date: tuesday, time: "10:00", held: 2 }, { date: tuesday, time: "11:00", held: 1 }];
    const [day] = openDays(load, at(tuesday, "08:00"));
    expect(day.times).not.toContain("10:00");
    expect(day.times).toContain("11:00");
    expect(day.full).toEqual(["10:00"]);
    expect(day.left).toEqual({ "11:00": 1 });
  });

  it("keeps a full day in the list but starts on one with room", () => {
    const now = at(tuesday, "08:00");
    const next = bookingDays(now)[1];
    const days = openDays(next.times.map((time) => ({ date: next.isoDate, time, held: 2 })), now);
    expect(days[1]).toMatchObject({ isoDate: next.isoDate, times: [], full: next.times });
    expect(defaultDay(days, now).isoDate).toBe(days[2].isoDate);
  });
});

function nextDay(iso: string) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
}

describe("booking validation", () => {
  it("accepts a complete request", () => expect(check().ok).toBe(true));

  it("rejects past, Sunday, Saturday 17:00, far-off and impossible slots", () => {
    expect(errors({ date: nextDay(tuesday), time: "10:00" }, at(nextDay(tuesday), "10:00"))).toEqual(["time"]);
    expect(errors({ date: "2020-01-07" })).toEqual(["date"]);
    expect(errors({ date: nextWeekday(0) })).toEqual(["date"]);
    expect(errors({ date: nextWeekday(6), time: "17:00" }, at(nextWeekday(6), "08:00"))).toEqual(["time"]);
    expect(errors({ date: "2999-01-01" })).toEqual(["date"]);
    expect(errors({ time: "10:15" })).toEqual(["time"]);
  });

  it("requires consent and every required field, whatever type arrives", () => {
    expect(errors({ consent: "true" })).toEqual(["consent"]);
    const result = validateBookingRequest({ serviceId: 1, phone: { a: 1 }, name: null });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors).sort()).toEqual(["brandId", "consent", "date", "model", "name", "phone", "serviceId", "time"]);
    expect(validateBookingRequest(null).ok).toBe(false);
    expect(errors({ phone: "--------" })).toEqual(["phone"]);
  });

  it("does not keep plates or phone numbers typed into free text", () => {
    const plate = ["ABC", "1234"].join("-");
    const result = check({ model: `迪爵 ${plate}`, note: `車牌 ${plate} 電話 0900000000` });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.model + result.value.note).not.toMatch(/ABC|1234|0900000000/);
  });
});

describe("booking token", () => {
  it("is 256 random bits and is stored only as a hash", async () => {
    const [a, b] = [newBookingToken(), newBookingToken()];
    expect(a).not.toBe(b);
    expect(Buffer.from(a, "base64url")).toHaveLength(32);
    expect(isBookingToken(a)).toBe(true);
    for (const bad of ["", a.slice(1), `${a}A`, `${a.slice(1)}/`, null, 5]) expect(isBookingToken(bad)).toBe(false);
    const hash = await hashBookingToken(a);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(a);
  });
});

describe("booking intake switch", () => {
  afterEach(() => vi.unstubAllEnvs());
  function env(patch: Record<string, string> = {}) {
    const values = {
      NODE_ENV: "production", BOOKING_ONLINE_ENABLED: "true", BOOKING_NOTICE_APPROVED: BOOKING_CONSENT_VERSION,
      SUPABASE_URL: "http://127.0.0.1:9", SUPABASE_SERVICE_ROLE_KEY: newBookingToken(), ADMIN_RP_ID: "desk.test", ADMIN_ORIGIN: "https://desk.test", NEXT_PUBLIC_SITE_URL: "https://shop.test", ...patch,
    };
    for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
    return bookingOpen();
  }

  it("is closed when nothing is set, in development too", () => {
    for (const NODE_ENV of ["production", "development"]) expect(env({ NODE_ENV, BOOKING_ONLINE_ENABLED: "", BOOKING_NOTICE_APPROVED: "" })).toBe(false);
  });

  it("opens only when every production decision is made", () => {
    expect(env()).toBe(true);
    for (const key of ["BOOKING_ONLINE_ENABLED", "BOOKING_NOTICE_APPROVED", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ADMIN_RP_ID", "ADMIN_ORIGIN", "NEXT_PUBLIC_SITE_URL"])
      expect(env({ [key]: "" }), key).toBe(false);
  });

  it("closes again when the notice changes, until the owner approves the new one", () => {
    expect(env({ BOOKING_NOTICE_APPROVED: "2026-12-booking-v1" })).toBe(false);
    expect(env({ BOOKING_NOTICE_APPROVED: "true" })).toBe(false);
    expect(env({ BOOKING_ONLINE_ENABLED: "1" })).toBe(false);
  });
});
