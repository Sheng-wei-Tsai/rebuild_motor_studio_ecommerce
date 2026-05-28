import { shopInfo } from "@/lib/data";

export function buildLocalBusinessSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "MotorcycleRepair",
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
    areaServed: ["天母", "士林", "台北"],
    makesOffer: ["機車保養", "機車維修", "排氣定檢", "二手車買賣", "老偉士專修"],
  };
}
