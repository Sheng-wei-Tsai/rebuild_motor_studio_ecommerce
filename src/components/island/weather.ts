export type Observation = {
  time: number;
  description: string;
  wind: number;
  temperature: number | null;
};
const hour = 3600000;
export function recent(time: number, now: number) {
  return time <= now + 5 * 60000 && now - time <= 2 * hour;
}

// The station table uses Taipei month/day without a year. Check both sides of New Year.
export function observation(html: string, now: number): Observation | null {
  const row = html.split("</tr>", 1)[0];
  if (!row.includes('data-cstname="天母"')) return null;
  const stamp = row.match(/(\d{2})\/(\d{2})<br[^>]*>\s*(\d{2}):(\d{2})/);
  const description = row.match(
    /headers="weather"[^>]*>\s*<img[^>]*title="([\u3400-\u9fff]{1,18})"/,
  )?.[1];
  if (!stamp || !description || description.includes("無觀測")) return null;
  const [, month, day, h, m] = stamp.map(Number);
  const year = new Date(now + 8 * hour).getUTCFullYear();
  const time = [year, year - 1]
    .map((y) => Date.UTC(y, month - 1, day, h - 8, m))
    .find((t) => recent(t, now));
  if (time === undefined) return null;
  const speed = Number(row.match(/class="wind_2 is-active">([\d.]+)</)?.[1]);
  const temp = Number(row.match(/class="tem-C is-active">([-\d.]+)</)?.[1]);
  return {
    time,
    description,
    wind: speed >= 0 && speed < 100 ? speed : 0,
    temperature: temp >= -30 && temp <= 55 ? temp : null,
  };
}

export function clockText(ms: number) {
  return new Date(ms + 8 * hour).toISOString().slice(11, 16);
}

export function conditions(now: number, data: Observation | null) {
  const local = new Date(now + 8 * hour);
  const days =
    (Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) -
      Date.UTC(local.getUTCFullYear(), 0, 0)) /
    (hour * 24);
  const rad = Math.PI / 180;
  const declination =
    23.44 * rad * Math.sin(((days - 81) * 2 * Math.PI) / 365.25);
  const latitude = 25.1143 * rad;
  const angle =
    ((local.getUTCHours() + local.getUTCMinutes() / 60 - 12) * 15 + 1.53) * rad;
  const height =
    Math.sin(latitude) * Math.sin(declination) +
    Math.cos(latitude) * Math.cos(declination) * Math.cos(angle);
  const daylight = Math.min(1, Math.max(0, (height + 0.1) * 4));
  const live = data && recent(data.time, now) ? data : null;
  const sky = live?.description ?? "";
  // Accumulated rainfall in the table does not mean it is raining now.
  const rain = /雨|雷陣/.test(sky);
  const clouds = rain
    ? 1
    : /陰|霧/.test(sky)
      ? 0.85
      : /雲/.test(sky)
        ? 0.54
        : 0.1;
  return { daylight, angle, height, clouds, rain, wind: live?.wind ?? 0, live };
}
export type Conditions = ReturnType<typeof conditions>;
