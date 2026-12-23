import { services, shopInfo } from "@/lib/data";

export const AREAS_SERVED = ["天母", "天母東路", "石牌", "蘭雅", "芝山", "士林", "北投", "榮總周邊", "台北"];

/** Owner-confirmed social profiles only (SHOP_SOCIAL_URLS, comma-separated https URLs). */
function socialUrls(): string[] {
  return (process.env.SHOP_SOCIAL_URLS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => URL.canParse(s) && new URL(s).protocol === "https:");
}

type LiveRating = { rating: number | null; userRatingCount: number | null };

/** Pass `live` only with numbers just read from Google Places; without them no rating is claimed. */
export function buildLocalBusinessSchema(live?: LiveRating) {
  const sameAs = socialUrls();
  const rated = live?.rating && live.rating >= 1 && live.rating <= 5 && live.userRatingCount && live.userRatingCount > 0;
  return {
    "@context": "https://schema.org",
    "@type": "MotorcycleRepair",
    // Same id on every page, so the rating block on / and /contact merges with the layout's.
    "@id": `${process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") || "http://localhost:3000"}/#shop`,
    name: `${shopInfo.nameCn} | ${shopInfo.nameEn}`,
    image: "/assets/original-logo.png",
    telephone: shopInfo.phone,
    address: {
      "@type": "PostalAddress",
      streetAddress: shopInfo.addressCn,
      addressLocality: "台北市",
      addressRegion: "士林區",
      addressCountry: "TW",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: shopInfo.latitude,
      longitude: shopInfo.longitude,
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        opens: "09:30",
        closes: "20:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: "Saturday",
        opens: "09:30",
        closes: "17:00",
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: "Sunday",
        opens: "00:00",
        closes: "00:00",
      },
    ],
    priceRange: "$$",
    areaServed: AREAS_SERVED,
    makesOffer: ["機車保養", "機車維修", "排氣定檢", "二手車買賣", "老偉士專修"],
    // Prices are omitted until confirmed (docs/launch-decisions.md).
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "好發達車業服務項目",
      itemListElement: services.map((s) => ({
        "@type": "Offer",
        itemOffered: { "@type": "Service", name: s.nameCn, description: s.description },
      })),
    },
    ...(sameAs.length ? { sameAs } : {}),
    ...(rated
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: live.rating, reviewCount: live.userRatingCount, bestRating: 5, worstRating: 1 } }
      : {}),
  };
}
