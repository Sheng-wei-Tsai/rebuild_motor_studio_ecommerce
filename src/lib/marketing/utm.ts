// Allowlisted channels and events for anonymous, aggregate-only counts
// (docs/service-privacy.md). Shared by the browser and the server.

export const CHANNELS = ["google_search", "google_maps", "ig", "threads", "line", "direct"] as const;
export type Channel = (typeof CHANNELS)[number];

export const EVENTS = ["booking_click", "line_click", "check_submit", "review_link_click", "guide_view"] as const;
export type MarketingEvent = (typeof EVENTS)[number];

export const CHANNEL_LABELS: Record<Channel, string> = {
  google_search: "Google 搜尋",
  google_maps: "Google 地圖",
  ig: "Instagram",
  threads: "Threads",
  line: "LINE",
  direct: "直接造訪／未標記",
};

export const EVENT_LABELS: Record<MarketingEvent, string> = {
  booking_click: "預約點擊",
  line_click: "LINE 點擊",
  check_submit: "完成快篩",
  review_link_click: "評論連結",
  guide_view: "看保養指南",
};

/** Anything off the allowlist, including typos and personal data, becomes "direct". */
export function normalizeChannel(value: unknown): Channel {
  const wanted = typeof value === "string" ? value.trim().toLowerCase() : "";
  return CHANNELS.find((c) => c === wanted) ?? "direct";
}

export const isMarketingEvent = (value: unknown): value is MarketingEvent => EVENTS.some((e) => e === value);

/** A shareable link to one of our own pages, tagged with its channel. */
export function buildUtmUrl(baseUrl: string, path: string, channel: Channel): string {
  const base = new URL(baseUrl);
  const url = new URL(path, base);
  if (!path.startsWith("/") || url.origin !== base.origin) throw new Error("path must stay on this site");
  url.searchParams.set("utm_source", channel);
  return url.toString();
}
