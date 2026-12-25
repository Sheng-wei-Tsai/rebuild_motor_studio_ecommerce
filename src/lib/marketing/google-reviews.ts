// Live Google Maps rating and reviews via Places API (New). Server only: the
// API key never leaves this file.
//
// Honesty rules: rating and count are Google's numbers untouched, or null.
// Nothing here ever substitutes a made-up value.

import { REVIEW_PICTURES } from "@/lib/csp.mjs";
import { shopInfo } from "@/lib/data";

const TTL_MS = 60 * 60_000;
const RETRY_MS = 60_000;
const MAX_REVIEWS = 5;
const FIELDS = "displayName,rating,userRatingCount,googleMapsUri,reviews";

export type GoogleReview = {
  author: string;
  authorUrl: string | null;
  authorPhoto: string | null;
  rating: number;
  text: string;
  /** Google machine-translated this text from the reviewer's language. */
  translated: boolean;
  relativeTime: string;
  url: string | null;
};

export type GoogleReviews = { mapsUrl: string; writeReviewUrl: string; reviews: GoogleReview[] } & (
  | { mode: "google"; rating: number; userRatingCount: number }
  | { mode: "fallback"; rating: null; userRatingCount: null }
);

type LocalizedText = { text?: string; languageCode?: string };
type PlaceResponse = {
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: {
    rating?: number;
    text?: LocalizedText;
    originalText?: LocalizedText;
    relativePublishTimeDescription?: string;
    googleMapsUri?: string;
    authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
  }[];
};

function httpsUrl(value: string | undefined): string | null {
  const raw = value?.trim().replace(/^\/\//, "https://") ?? "";
  return URL.canParse(raw) && new URL(raw).protocol === "https:" ? raw : null;
}

/** The content policy lets in this one host. Any other picture is left out, and the page shows the first letter of the name. */
const picture = (value: string | undefined) => {
  const url = httpsUrl(value);
  return url && new URL(url).origin === REVIEW_PICTURES ? url : null;
};

const placeId = () => process.env.GOOGLE_PLACES_ID?.trim() ?? "";
const placesKey = () => process.env.GOOGLE_PLACES_API_KEY?.trim() ?? "";

/** Which settings exist, for the owner console. Never the values. */
export const googleReviewsConfig = () => ({
  placeId: Boolean(placeId()),
  apiKey: Boolean(placesKey()),
  reviewUrl: Boolean(httpsUrl(process.env.GOOGLE_REVIEW_URL)),
});

function links(liveMapsUri?: string) {
  const search = new URL("https://www.google.com/maps/search/?api=1");
  search.searchParams.set("query", `${shopInfo.nameCn} ${shopInfo.addressCn}`);
  const mapsUrl = httpsUrl(liveMapsUri) ?? httpsUrl(process.env.GOOGLE_MAPS_URL) ?? search.toString();
  const byPlace = placeId() ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId())}` : null;
  return { mapsUrl, writeReviewUrl: httpsUrl(process.env.GOOGLE_REVIEW_URL) ?? byPlace ?? mapsUrl };
}

/** Google's own order, limited to 4-5 star reviews with text. The page says so. */
function highlights(place: PlaceResponse): GoogleReview[] {
  return (place.reviews ?? [])
    .flatMap((r) => {
      const text = r.text?.text?.trim();
      const author = r.authorAttribution?.displayName?.trim();
      if (!text || !author || !r.rating || r.rating < 4) return [];
      const original = r.originalText?.languageCode;
      return {
        author,
        authorUrl: httpsUrl(r.authorAttribution?.uri),
        authorPhoto: picture(r.authorAttribution?.photoUri),
        rating: r.rating,
        text,
        translated: Boolean(original && original !== r.text?.languageCode),
        relativeTime: r.relativePublishTimeDescription ?? "",
        url: httpsUrl(r.googleMapsUri),
      };
    })
    .slice(0, MAX_REVIEWS);
}

async function load(fetchImpl: typeof fetch): Promise<GoogleReviews> {
  try {
    const res = await fetchImpl(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId())}?languageCode=zh-Hant`, {
      headers: { "X-Goog-Api-Key": placesKey(), "X-Goog-FieldMask": FIELDS },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: TTL_MS / 1000 },
    });
    if (res.ok) {
      const place = (await res.json()) as PlaceResponse;
      if (place.rating && place.userRatingCount)
        return {
          mode: "google",
          rating: place.rating,
          userRatingCount: place.userRatingCount,
          reviews: highlights(place),
          ...links(place.googleMapsUri),
        };
    }
    console.warn(`google reviews: no live rating (HTTP ${res.status})`);
  } catch (error) {
    console.warn(`google reviews: request failed (${error instanceof Error ? error.name : "unknown"})`);
  }
  return fallback();
}

const fallback = (): GoogleReviews => ({ mode: "fallback", rating: null, userRatingCount: null, reviews: [], ...links() });

let cache: { place: string; expires: number; value: Promise<GoogleReviews> } | null = null;

export async function getGoogleReviews({ fetchImpl = fetch, now = Date.now() }: { fetchImpl?: typeof fetch; now?: number } = {}): Promise<GoogleReviews> {
  const place = placeId();
  if (!place || !placesKey()) return fallback();
  if (cache?.place === place && cache.expires > now) return cache.value;
  const entry = { place, expires: now + TTL_MS, value: load(fetchImpl) };
  cache = entry;
  const value = await entry.value;
  // A failure is remembered briefly so an outage does not slow every visit.
  if (value.mode === "fallback") entry.expires = now + RETRY_MS;
  return value;
}

/** Test-only. */
export function resetGoogleReviewsCache() {
  cache = null;
}
