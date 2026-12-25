import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/care/calendar/route";
import {
  CARE_ITEMS, addDays, careIcs, careItem, dayForMileage, emissionDay, emissionWindow, googleCalendarUrl, inRange, isDate, rainDay, tripDay,
} from "@/lib/care-calendar";
import { services } from "@/lib/data";

const today = "2026-12-25"; // Friday
const event = { item: careItem("maintenance")!, date: "2027-02-01", base: "https://example.test", channel: "line" as const };
const unfold = (ics: string) => ics.replace(/\r\n /g, "");

describe("dates", () => {
  it("accepts only real days, from tomorrow to two years ahead", () => {
    expect(isDate("2028-02-29")).toBe(true);
    for (const bad of ["2027-02-29", "2027-13-01", "2027-1-1", "", null, "2027-02-01T00:00"]) expect(isDate(bad)).toBe(false);
    expect(inRange(today, today)).toBe(false);
    expect(inRange("2026-12-26", today)).toBe(true);
    expect(inRange(addDays(today, 731), today)).toBe(false);
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("estimates the day from the rider's own numbers and refuses extremes", () => {
    expect(dayForMileage(12000, 12400, 100, today)).toEqual({ date: "2027-01-22" });
    expect(dayForMileage(12000, 12001, 5000, today)).toEqual({ date: "2026-12-26" });
    // 2 days ahead is Sunday: the shop is closed, so Monday.
    expect(dayForMileage(0, 100, 350, today)).toEqual({ date: "2026-12-28" });
    for (const [now, next, weekly] of [[12000, 12000, 50], [-1, 100, 50], [0, 1_000_000, 50], [0, 100, 0], [0, 100, 5001], [0, 999_999, 1], [NaN, 100, 50], [1.5, 100, 50]])
      expect(dayForMileage(now, next, weekly, today)).toHaveProperty("error");
  });

  it("finds the inspection window, across New Year and when it is done", () => {
    expect(emissionWindow(3, today)).toEqual({ from: "2027-02-01", to: "2027-04-30" });
    expect(emissionWindow(1, today)).toEqual({ from: "2026-12-01", to: "2027-02-28" });
    expect(emissionWindow(1, today, true)).toEqual({ from: "2027-12-01", to: "2028-02-29" });
    expect(emissionWindow(12, today)).toEqual({ from: "2026-11-01", to: "2027-01-31" });
    expect(emissionWindow(12, "2027-01-15")).toEqual({ from: "2026-11-01", to: "2027-01-31" });
    expect(emissionWindow(12, "2027-02-01")).toEqual({ from: "2027-11-01", to: "2028-01-31" });
    // Not open yet, so there is nothing to skip.
    expect(emissionWindow(3, today, true)).toEqual({ from: "2027-02-01", to: "2027-04-30" });
    expect(emissionDay({ from: "2026-12-01" }, today)).toBe("2026-12-26");
    for (let month = 1; month <= 12; month++) expect(emissionWindow(month, today).to >= today).toBe(true);
  });

  it("puts the rain and trip checks on open days still ahead", () => {
    expect(rainDay(today)).toBe("2027-04-15");
    expect(rainDay("2027-04-15")).toBe("2028-04-15");
    expect(tripDay("2027-02-05", today)).toBe("2027-01-29");
    expect(tripDay("2026-12-28", today)).toBe("2026-12-26");
  });
});

describe("calendar file", () => {
  const ics = careIcs(event, new Date("2026-12-25T04:05:06.789Z"));

  it("follows RFC 5545: CRLF, folding by octets, escaping, Taipei time", () => {
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics).not.toContain("\uFFFD");
    const text = unfold(ics);
    expect(text).toContain("DTSTART;TZID=Asia/Taipei:20270201T100000\r\n");
    expect(text).toContain("TZOFFSETTO:+0800");
    expect(text).toContain("DTSTAMP:20261225T040506Z\r\n");
    expect(text).toMatch(/DESCRIPTION:.*還沒有預約。\\n預約：https:\/\/example\.test\/booking\?service=maintenance&utm_source=line\\n/);
    expect(unfold(careIcs({ ...event, item: { ...event.item, short: "a,b;c\\d" } }, new Date()))).toContain("SUMMARY:機車a\\,b\\;c\\\\d：");
    expect(text.match(/BEGIN:VALARM/g)).toHaveLength(2);
  });

  it("keeps one id per item and day, so adding it twice does not double it", () => {
    const uid = (e = event) => /UID:(.*)\r\n/.exec(careIcs(e, new Date()))![1];
    expect(uid()).toBe(uid());
    expect(uid({ ...event, date: "2027-02-02" })).not.toBe(uid());
  });

  it("offers the same day to Google Calendar and points at real services", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.searchParams.get("dates")).toBe("20270201T100000/20270201T103000");
    expect(url.searchParams.get("ctz")).toBe("Asia/Taipei");
    for (const item of CARE_ITEMS) expect(services.some((s) => s.id === item.service)).toBe(true);
  });
});

describe("GET /api/care/calendar", () => {
  afterEach(() => vi.useRealTimers());
  const get = (query: string) => GET(new Request(`https://example.test/api/care/calendar?${query}`));

  it("returns the file, and only allowlisted channels", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T04:00:00Z") });
    const res = await get("item=emission-test&date=2027-02-01&from=someone@example.test");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("content-disposition")).toContain("haofada-emission-test-2027-02-01.ics");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(unfold(await res.text())).toContain("service=emission-test&utm_source=direct");
  });

  it("refuses unknown items and impossible days", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T04:00:00Z") });
    for (const query of ["", "item=oil&date=2027-02-01", "item=rain&date=2026-12-25", "item=rain&date=2027-02-30", "item=rain&date=2030-01-01", "item=rain&date=2027-02-01%0D%0AX:1"])
      expect((await get(query)).status, query).toBe(400);
  });
});
