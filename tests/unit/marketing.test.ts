import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as journalPost } from "@/app/api/admin/journal/route";
import { GET as marketingGet } from "@/app/api/admin/marketing/route";
import { POST as replyPost } from "@/app/api/admin/review-reply/route";
import { POST as eventPost } from "@/app/api/marketing/event/route";
import { GoogleReviewsView } from "@/components/GoogleReviewsSection";
import { testimonials } from "@/lib/data";
import { buildDeliveryThanksFlex } from "@/lib/line/client";
import { recordMarketingEvent, resetMemoryMarketingStore, summarizeMarketingEvents } from "@/lib/marketing/event-store";
import { getGoogleReviews, resetGoogleReviewsCache } from "@/lib/marketing/google-reviews";
import { INCENTIVE_PATTERN, generateReviewReply } from "@/lib/marketing/review-reply";
import { CHANNELS, EVENTS, buildUtmUrl, normalizeChannel } from "@/lib/marketing/utm";
import { buildLocalBusinessSchema } from "@/lib/seo";

const BASE = "https://haofada.test";
const PLACE = "place-for-tests";
const apiKey = randomBytes(12).toString("hex");
const adminKey = randomBytes(12).toString("hex");
const PRICE = /NT\s?\$|\$\s?\d|\d\s*(元|塊)/;

beforeEach(() => {
  for (const key of [
    "GOOGLE_PLACES_ID", "GOOGLE_PLACES_API_KEY", "GOOGLE_REVIEW_URL", "GOOGLE_MAPS_URL",
    "GEMINI_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JOURNAL_ADMIN_TOKEN",
  ]) vi.stubEnv(key, "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", BASE);
  resetGoogleReviewsCache();
  resetMemoryMarketingStore();
});
afterEach(() => vi.unstubAllEnvs());

const review = (name: string, rating: number, text: string, extra: object = {}) => ({
  rating,
  relativePublishTimeDescription: "2 個月前",
  text: { text, languageCode: "zh-Hant" },
  originalText: { text, languageCode: "zh-Hant" },
  authorAttribution: { displayName: name, uri: "https://www.google.com/maps/contrib/1", photoUri: "//lh3.googleusercontent.com/a/1" },
  googleMapsUri: "https://www.google.com/maps/reviews/1",
  ...extra,
});
const place = {
  displayName: { text: "好發達車業" },
  rating: 4.6,
  userRatingCount: 37,
  googleMapsUri: "https://maps.google.com/?cid=42",
  reviews: [
    review("車友甲", 5, "師傅說明很清楚"),
    review("車友乙", 2, "等很久"),
    review("車友丙", 4, "保養仔細", { originalText: { text: "Careful work", languageCode: "en" } }),
    review("車友丁", 5, ""),
  ],
};
const configure = () => {
  vi.stubEnv("GOOGLE_PLACES_ID", PLACE);
  vi.stubEnv("GOOGLE_PLACES_API_KEY", apiKey);
};
const placesFetch = (body: unknown = place, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));

describe("getGoogleReviews", () => {
  it("calls Places API (New) server-side and keeps the real rating and count", async () => {
    configure();
    const fetchImpl = placesFetch();
    const data = await getGoogleReviews({ fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe(`https://places.googleapis.com/v1/places/${PLACE}?languageCode=zh-Hant`);
    expect(init?.headers).toEqual({
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "displayName,rating,userRatingCount,googleMapsUri,reviews",
    });
    expect(data).toMatchObject({ mode: "google", rating: 4.6, userRatingCount: 37, mapsUrl: place.googleMapsUri });
    expect(data.reviews.map((r) => r.author)).toEqual(["車友甲", "車友丙"]);
    expect(data.reviews[0]).toMatchObject({
      rating: 5, text: "師傅說明很清楚", relativeTime: "2 個月前", translated: false,
      authorPhoto: "https://lh3.googleusercontent.com/a/1", url: "https://www.google.com/maps/reviews/1",
    });
    expect(data.reviews[1].translated).toBe(true);
    expect(JSON.stringify(data)).not.toContain(apiKey);
  });

  it("caches within the TTL, shares concurrent calls and refetches afterwards", async () => {
    configure();
    const fetchImpl = placesFetch();
    const now = 1_000_000;
    await Promise.all([getGoogleReviews({ fetchImpl, now }), getGoogleReviews({ fetchImpl, now })]);
    await getGoogleReviews({ fetchImpl, now: now + 59 * 60_000 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await getGoogleReviews({ fetchImpl, now: now + 61 * 60_000 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["HTTP error", async () => Response.json({ rating: 5, userRatingCount: 999 }, { status: 403 })],
    ["network error", async () => { throw new TypeError("offline"); }],
    ["malformed body", async () => new Response("<html>")],
    ["place without ratings", async () => Response.json({ displayName: { text: "x" } })],
  ])("falls back without numbers on %s, and retries soon", async (_name, impl) => {
    configure();
    const now = 1_000_000;
    const data = await getGoogleReviews({ fetchImpl: impl as typeof fetch, now });
    expect(data).toMatchObject({ mode: "fallback", rating: null, userRatingCount: null, reviews: [] });
    expect(data.writeReviewUrl).toBe(`https://search.google.com/local/writereview?placeid=${PLACE}`);
    expect((await getGoogleReviews({ fetchImpl: placesFetch(), now: now + 61_000 })).mode).toBe("google");
  });

  it("does not call Google while unconfigured and links to a safe Maps search", async () => {
    const fetchImpl = placesFetch();
    const data = await getGoogleReviews({ fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(data).toMatchObject({ mode: "fallback", rating: null, userRatingCount: null, reviews: [] });
    expect(new URL(data.mapsUrl).searchParams.get("query")).toBe("好發達車業 台北市士林區天母東路8巷99號");
    expect(data.writeReviewUrl).toBe(data.mapsUrl);
  });

  it("uses owner URLs only when they are https", async () => {
    vi.stubEnv("GOOGLE_REVIEW_URL", "https://g.page/r/example/review");
    vi.stubEnv("GOOGLE_MAPS_URL", "https://maps.app.goo.gl/example");
    expect(await getGoogleReviews()).toMatchObject({ mapsUrl: "https://maps.app.goo.gl/example", writeReviewUrl: "https://g.page/r/example/review" });
    vi.stubEnv("GOOGLE_REVIEW_URL", "javascript:alert(1)");
    vi.stubEnv("GOOGLE_MAPS_URL", "http://insecure.test");
    const data = await getGoogleReviews();
    expect(data.mapsUrl).toMatch(/^https:\/\/www\.google\.com\/maps\/search/);
    expect(data.writeReviewUrl).toBe(data.mapsUrl);
  });
});

describe("Google reviews section and schema", () => {
  const render = (data: Awaited<ReturnType<typeof getGoogleReviews>>) => renderToStaticMarkup(createElement(GoogleReviewsView, { data, variant: "home" }));

  it("shows live numbers with Google attribution, filter notice and matching JSON-LD", async () => {
    configure();
    const html = render(await getGoogleReviews({ fetchImpl: placesFetch() }));
    expect(html).toContain("4.6");
    expect(html).toContain("37 則 Google 地圖真實評價");
    expect(html).toContain("資料來源：Google 地圖");
    expect(html).toContain('translate="no">Google Maps<');
    expect(html).toMatch(/4 星以上/);
    expect(html).toContain("由 Google 翻譯");
    expect(html).not.toContain("等很久");
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
    expect(schema.aggregateRating).toEqual({ "@type": "AggregateRating", ratingValue: 4.6, reviewCount: 37, bestRating: 5, worstRating: 1 });
  });

  it("shows no rating, count, schema or placeholder testimonial in fallback mode", async () => {
    const html = render(await getGoogleReviews());
    expect(html).toContain("前往 Google 地圖看車主真實評價");
    expect(html).toContain("歡迎留下一則 Google 評論");
    expect(html).not.toMatch(/ld\+json|★|\d\.\d|\d+\s*則/);
    for (const t of testimonials) expect(html).not.toContain(t.quote);
  });

  it("adds aggregateRating only for real values", () => {
    expect(buildLocalBusinessSchema()).not.toHaveProperty("aggregateRating");
    for (const live of [{ rating: null, userRatingCount: null }, { rating: 0, userRatingCount: 3 }, { rating: 4.5, userRatingCount: 0 }])
      expect(buildLocalBusinessSchema(live)).not.toHaveProperty("aggregateRating");
    expect(buildLocalBusinessSchema({ rating: 4.5, userRatingCount: 8 })["@id"]).toBe(buildLocalBusinessSchema()["@id"]);
  });
});

describe("generateReviewReply", () => {
  const gemini = (reply: string) => ({
    apiKey: "test",
    fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reply }) }] } }] })),
  });

  it("thanks a 5-star rider with bike, service and local wording", async () => {
    const r = await generateReviewReply({ reviewerName: "王先生", rating: 5, reviewText: "六代勁戰換機油，師傅很細心" });
    expect(r).toMatchObject({ tone: "positive", engine: "rules" });
    for (const part of ["王先生", "六代勁戰", "換機油", "天母", "謝謝"]) expect(r.reply).toContain(part);
    expect(r.reply).not.toMatch(PRICE);
    expect(r.reply).not.toMatch(INCENTIVE_PATTERN);
  });

  it.each([1, 2, 3] as const)("apologises and offers a re-check for %s stars", async (rating) => {
    const r = await generateReviewReply({ rating, reviewText: "煞車修完還是有聲音，態度很差" });
    expect(r.tone).toBe("critical");
    expect(r.reply).toContain("抱歉");
    expect(r.reply).toContain("(02) 2873-5552");
    expect(r.reply).toContain("煞車");
    expect(r.reply).not.toMatch(/誤會|不實|但是您|期待再次/);
    expect(r.reply).not.toMatch(INCENTIVE_PATTERN);
  });

  it("does not invent a bike or service the review never mentions", async () => {
    const r = await generateReviewReply({ rating: 5, reviewText: "" });
    expect(r.detected).toEqual({ bike: null, service: null });
    expect(r.reply).not.toMatch(/勁戰|迪爵|機油|undefined|null/);
  });

  it("redacts plates and phones before Gemini and in the reply", async () => {
    const options = gemini("謝謝您的支持，祝您騎乘平安，歡迎再回天母找我們保養。");
    const r = await generateReviewReply({ reviewerName: "陳 0912345678", rating: 5, reviewText: "ABC-1234 迪爵保養很棒 0912-345-678", serviceContext: "車牌 XYZ-5678" }, options);
    const sent = String(options.fetchImpl.mock.calls[0][1]?.body);
    expect(sent).not.toMatch(/ABC-?1234|0912|XYZ-?5678/);
    expect(r).toMatchObject({ engine: "gemini", redacted: true });
    expect((await generateReviewReply({ reviewerName: "陳 0912345678", rating: 5, reviewText: "好" })).reply).not.toMatch(/0912|隱藏/);
  });

  it.each([
    "謝謝您，下次換機油只要 300 元，歡迎再回天母找我們。",
    "謝謝您，下次換機油只要三百元，歡迎再回天母找我們。",
    "謝謝支持，下次回廠享折扣，歡迎再回天母找我們。",
    "謝謝五星好評，下次送您小禮物，歡迎再回天母找我們。",
    "謝謝您，下次免費檢查，歡迎再回天母找我們。",
    "謝謝您，請看 https://spam.test 了解更多好發達車業。",
    "謝謝您，請打 0987654321 找好發達車業的師傅。",
    "謝謝您騎了 88000 公里還來找我們，好發達車業祝您平安。",
    "",
  ])("rejects unsafe Gemini text: %s", async (bad) => {
    const r = await generateReviewReply({ rating: 5, reviewText: "很好" }, gemini(bad));
    expect(r.engine).toBe("rules");
    expect(r.reply).not.toBe(bad);
  });

  it("rejects a defensive or contactless Gemini reply to criticism", async () => {
    for (const bad of ["抱歉，但是您誤會了，請致電 (02) 2873-5552。", "很抱歉讓您失望，我們會改進，謝謝您告訴我們。"])
      expect((await generateReviewReply({ rating: 1, reviewText: "很差" }, gemini(bad))).engine).toBe("rules");
    const good = "很抱歉讓您失望了，請致電 (02) 2873-5552 或到店，讓師傅當面重新檢查。";
    expect(await generateReviewReply({ rating: 1, reviewText: "很差" }, gemini(good))).toMatchObject({ engine: "gemini", reply: good });
  });
});

describe("UTM channels and aggregate events", () => {
  it("maps anything off the allowlist to direct", () => {
    for (const c of CHANNELS) expect(normalizeChannel(c)).toBe(c);
    expect(normalizeChannel(" IG ")).toBe("ig");
    for (const bad of ["facebook", "0912345678", "a@b.test", "ig?x=1", "__proto__", "", null, undefined, 7, {}]) expect(normalizeChannel(bad)).toBe("direct");
  });

  it("builds links on the shop's own origin only", () => {
    expect(buildUtmUrl(`${BASE}/`, "/booking", "google_maps")).toBe(`${BASE}/booking?utm_source=google_maps`);
    expect(buildUtmUrl(BASE, "/booking?service=repair", "line")).toBe(`${BASE}/booking?service=repair&utm_source=line`);
    for (const bad of ["https://evil.test/", "//evil.test", "/\\evil.test"]) expect(() => buildUtmUrl(BASE, bad, "ig")).toThrow();
  });

  it("counts by Taipei date, channel and event", async () => {
    await recordMarketingEvent({ channel: "ig", event: "booking_click" }, new Date("2026-12-22T17:00:00Z"));
    await recordMarketingEvent({ channel: "ig", event: "booking_click" }, new Date("2026-12-23T01:00:00Z"));
    await recordMarketingEvent({ channel: "line", event: "line_click" }, new Date("2026-10-01T00:00:00Z"));
    const summary = await summarizeMarketingEvents(new Date("2026-12-23T02:00:00Z"));
    expect(summary).toMatchObject({ days: 30, since: "2026-11-24", storage: "memory" });
    expect(summary.channels.find((c) => c.channel === "ig")).toMatchObject({ total: 2, counts: { booking_click: 2, line_click: 0 } });
    expect(summary.channels.find((c) => c.channel === "line")?.total).toBe(0);
    expect(summary.channels.map((c) => c.channel)).toEqual([...CHANNELS]);
  });

  const send = (body: unknown, headers: Record<string, string> = {}) =>
    eventPost(new Request(`${BASE}/api/marketing/event`, {
      method: "POST",
      headers: { "content-type": "application/json", host: "haofada.test", "x-forwarded-for": randomBytes(4).toString("hex"), ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }));

  it("stores only allowlisted values and sets no cookie", async () => {
    const res = await send({ channel: "0912345678", event: "booking_click", note: "ABC-1234", url: "https://x.test/?name=me" });
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toBeNull();
    const summary = JSON.stringify(await summarizeMarketingEvents());
    expect(summary).not.toMatch(/0912|ABC|x\.test/);
    expect((await summarizeMarketingEvents()).channels.find((c) => c.channel === "direct")?.counts.booking_click).toBe(1);
  });

  it("rejects unknown events, bad bodies, oversize and cross-site posts, and rate-limits", async () => {
    for (const bad of [{ channel: "ig", event: "free text" }, { channel: "ig", event: "toString" }, null, "not json", "x".repeat(2000)]) expect((await send(bad)).status).toBe(400);
    expect((await send({ channel: "ig", event: "line_click" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    const statuses = [];
    for (let i = 0; i < 40; i++) statuses.push((await send({ channel: "ig", event: "line_click" }, { "x-forwarded-for": "one" })).status);
    expect(statuses[0]).toBe(204);
    expect(statuses.at(-1)).toBe(429);
  });

  it("keeps the migration allowlists and access rules in step with the code", () => {
    const sql = readFileSync("supabase/migrations/003_marketing_events.sql", "utf8");
    for (const value of [...CHANNELS, ...EVENTS]) expect(sql).toContain(`'${value}'`);
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/revoke all on public\.marketing_channel_events from public, anon, authenticated/);
    expect(sql).toMatch(/revoke all on function [^;]+ from public, anon, authenticated/);
    expect(sql).not.toMatch(/create policy/i);
  });
});

describe("buildDeliveryThanksFlex", () => {
  const input = { bikeModel: "迪爵 ABC-1234", workSummary: "更換機油與齒輪油", nextCheckNote: "約 3,000 公里後檢查機油", reviewUrl: "https://g.page/r/example/review" };

  it("summarises the visit with an optional, incentive-free review button", () => {
    const message = buildDeliveryThanksFlex(input);
    const raw = JSON.stringify(message);
    expect(message).toMatchObject({ type: "flex", contents: { type: "bubble" } });
    expect(String(message.altText).length).toBeLessThanOrEqual(400);
    for (const part of ["迪爵", input.workSummary, input.nextCheckNote, "如果滿意，幫師傅留個 Google 評論 ⭐", input.reviewUrl]) expect(raw).toContain(part);
    expect(raw).not.toContain("ABC-1234");
    expect(raw).not.toMatch(INCENTIVE_PATTERN);
    expect(raw).not.toContain('"text":""');
  });

  it.each(["", "http://g.page/r/x", "javascript:alert(1)", "not a url", undefined])("leaves the review button out for %s", (reviewUrl) => {
    const raw = JSON.stringify(buildDeliveryThanksFlex({ bikeModel: "", workSummary: "", reviewUrl }));
    expect(raw).not.toContain("Google");
    expect(raw).not.toContain('"text":""');
  });
});

describe("owner marketing API", () => {
  const request = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
    new Request(`${BASE}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", host: "haofada.test", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  const input = { rating: 5, reviewText: "很好" };
  const reply = (body: unknown, headers?: Record<string, string>) => replyPost(request("/api/admin/review-reply", body, headers));

  it("answers 401 without a session and 503 in production without a token", async () => {
    expect((await reply(input)).status).toBe(401);
    expect((await marketingGet(request("/api/admin/marketing"))).status).toBe(401);
    vi.stubEnv("NODE_ENV", "production");
    expect((await reply(input)).status).toBe(503);
    expect((await marketingGet(request("/api/admin/marketing"))).status).toBe(503);
  });

  it("accepts the journal token, validates input and never returns the API key", async () => {
    vi.stubEnv("JOURNAL_ADMIN_TOKEN", adminKey);
    vi.stubEnv("GOOGLE_PLACES_API_KEY", apiKey);
    const auth = { authorization: `Bearer ${adminKey}` };
    expect((await reply(input, { authorization: "Bearer wrong" })).status).toBe(401);
    const ok = await reply(input, auth);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("no-store");
    expect((await ok.json()).reply).toContain("謝謝");
    for (const bad of [{ rating: 6, reviewText: "x" }, { rating: 4.5, reviewText: "x" }, { rating: 5 }, { rating: 5, reviewText: "x".repeat(5000) }])
      expect((await reply(bad, auth)).status).toBe(400);
    const status = await marketingGet(request("/api/admin/marketing", undefined, auth));
    const text = await status.text();
    expect(JSON.parse(text)).toMatchObject({ config: { placeId: false, apiKey: true, reviewUrl: false }, google: { mode: "fallback" } });
    expect(text).not.toContain(apiKey);
  });

  it("requires same-origin for cookie sessions", async () => {
    const login = await journalPost(request("/api/admin/journal", { action: "login", demo: true }));
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    expect((await reply(input, { cookie })).status).toBe(200);
    expect((await reply(input, { cookie, origin: "https://evil.test" })).status).toBe(403);
  });
});
