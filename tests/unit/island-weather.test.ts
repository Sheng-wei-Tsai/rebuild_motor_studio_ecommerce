import { expect, it } from "vitest";
import {
  clockText,
  conditions,
  observation,
} from "../../src/components/island/weather";
const now = Date.parse("2026-12-26T08:30:00+08:00");
const sample =
  '<tr data-cstname="天母"><th>12/26<br class="visible-md"> 08:00</th><td><span class="tem-C is-active">11.6</span></td><td headers="weather" class="is_show"><img title="陰"></td><td><span class="wind_2 is-active">1.6</span></td><td headers="rain">1.5</td></tr>';
it("distinguishes observed rain from accumulated rainfall", () => {
  const data = observation(sample, now)!;
  expect(data).toMatchObject({
    wind: 1.6,
    temperature: 11.6,
    description: "陰",
  });
  expect(clockText(data.time)).toBe("08:00");
  expect(conditions(now, data).rain).toBe(false);
  expect(
    conditions(now, observation(sample.replace("陰", "陰有雨"), now)).rain,
  ).toBe(true);
});
it("falls back to local solar time if observations are stale or missing", () => {
  const noon = Date.parse("2026-12-26T12:00:00+08:00");
  expect(observation(sample, noon)).toBeNull();
  expect(observation("Not found", now)).toBeNull();
  expect(conditions(noon, observation(sample, now))).toMatchObject({
    live: null,
    daylight: 1,
  });
  expect(conditions(noon + 12 * 3600000, null).daylight).toBe(0);
});
it("uses the prior year for a Dec 31 reading after midnight", () => {
  const jan = Date.parse("2027-01-01T00:05:00+08:00");
  const last = observation(
    sample.replace("12/26", "12/31").replace("08:00", "23:00"),
    jan,
  );
  expect(last?.time).toBe(Date.parse("2026-12-31T23:00:00+08:00"));
});
it("ignores foreign stations and future records", () => {
  expect(observation(sample.replace("天母", "北投"), now)).toBeNull();
  expect(observation(sample.replace("08:00", "10:00"), now)).toBeNull();
});
