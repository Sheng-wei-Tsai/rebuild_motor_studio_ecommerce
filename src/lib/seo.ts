import { siteUrl } from "@/lib/site";
import { directionsUrl } from "@/lib/hours";
import { services, shopInfo } from "@/lib/data";

export const AREAS_SERVED = ["天母", "天母東路", "石牌", "蘭雅", "芝山", "士林", "北投", "榮總周邊", "台北"];

/** Owner-confirmed social profiles only (SHOP_SOCIAL_URLS, comma-separated https URLs). */
function socialUrls(): string[] {
  return (process.env.SHOP_SOCIAL_URLS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => URL.canParse(s) && new URL(s).protocol === "https:");
}

export function buildLocalBusinessSchema() {
  const base = siteUrl();
  const [weekdayOpen, weekdayClose] = shopInfo.hoursWeekday.split("-");
  const [satOpen, satClose] = shopInfo.hoursSaturday.split("-");
  const sameAs = socialUrls();
  return {
    "@context": "https://schema.org",
    "@type": "MotorcycleRepair",
    "@id": base + "/#shop",
    url: base + "/",
    name: shopInfo.nameCn,
    alternateName: shopInfo.nameEn,
    image: base + "/assets/owner/191031-0004_orig.jpg",
    logo: base + "/assets/original-logo.png",
    telephone: shopInfo.telHref.slice(4),
    hasMap: directionsUrl,
    subjectOf: [
      { "@type": "WebPage", url: base + "/contact", inLanguage: "zh-Hant" },
      { "@type": "WebPage", url: base + "/en/contact", inLanguage: "en" },
    ],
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
        opens: weekdayOpen,
        closes: weekdayClose,
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: "Saturday",
        opens: satOpen,
        closes: satClose,
      },
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: "Sunday",
        opens: "00:00",
        closes: "00:00",
      },
    ],
    areaServed: [...AREAS_SERVED, "Tianmu", "Shilin", "Zhishan", "Taipei"],
    // Prices are omitted until confirmed (docs/launch-decisions.md).
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "好發達車業服務項目",
      itemListElement: services.map((s) => ({
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: s.nameCn,
          alternateName: s.nameEn,
          description: s.description,
          provider: { "@id": base + "/#shop" },
          url: base + "/en/booking?service=" + s.id,
        },
      })),
    },
    ...(sameAs.length ? { sameAs } : {}),
  };
}
