import { afterEach, describe, expect, it, vi } from "vitest";
import { bookingDays, buildBookingSlots, openDays, validateBookingRequest } from "@/lib/booking";
import { bookingIntake } from "@/lib/booking/config";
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

  it("removes only times that reached the owner's capacity", () => {
    const load = [{ date: tuesday, time: "10:00", held: 2 }, { date: tuesday, time: "11:00", held: 1 }];
    const times = openDays(load, 2, at(tuesday, "08:00"))[0].times;
    expect(times).not.toContain("10:00");
    expect(times).toContain("11:00");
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
      NODE_ENV: "production", BOOKING_ONLINE_ENABLED: "true", BOOKING_SLOT_CAPACITY: "2", BOOKING_RETENTION_DAYS: "30",
      SUPABASE_URL: "http://127.0.0.1:9", SUPABASE_SERVICE_ROLE_KEY: newBookingToken(),
      CRON_SECRET: newBookingToken(), ADMIN_RP_ID: "shop.test", ADMIN_ORIGIN: "https://shop.test", ...patch,
    };
    for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
    return bookingIntake();
  }

  it("opens only when every production decision is made", () => {
    expect(env()).toEqual({ open: true, capacity: 2, retentionDays: 30 });
    for (const key of ["BOOKING_ONLINE_ENABLED", "BOOKING_SLOT_CAPACITY", "BOOKING_RETENTION_DAYS", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "CRON_SECRET", "ADMIN_RP_ID", "ADMIN_ORIGIN"])
      expect(env({ [key]: "" }), key).toEqual({ open: false });
  });

  it("stays closed on malformed settings", () => {
    for (const [key, value] of [["BOOKING_ONLINE_ENABLED", "1"], ["BOOKING_SLOT_CAPACITY", "0"], ["BOOKING_SLOT_CAPACITY", "two"], ["BOOKING_SLOT_CAPACITY", "1.5"], ["BOOKING_RETENTION_DAYS", "-1"]])
      expect(env({ [key]: value }), `${key}=${value}`).toEqual({ open: false });
  });
});
