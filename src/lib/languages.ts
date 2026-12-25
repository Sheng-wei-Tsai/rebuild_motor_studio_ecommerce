export const englishSections = {
  "": "Scooter repair in Tianmu",
  trade: "Buy or sell a scooter",
  services: "Workshop services",
  cases: "Inside the workshop",
  journal: "Workshop journal",
  guide: "Rider guides",
  check: "Describe a problem",
  care: "Service reminders",
  "used-bikes": "Used scooters",
  new: "New scooters",
  shop: "Parts and accessories",
  about: "About Haofada",
  contact: "Hours and directions",
  booking: "Plan a visit",
  careers: "Motorcycle technicians wanted",
} as const;
export type Section = keyof typeof englishSections;
export const isEnglish = (url: string) => url === "/en" || url.startsWith("/en/");
export const englishPath = (key: string) => (key ? "/en/" + key : "/en");

// Keep only public, finite choices. Never forward free text or private booking links.
const filters: Record<string, Record<string, readonly string[]>> = {
  trade: { intent: ["buy", "sell", "new"] },
  new: {
    brand: ["ALL", "SYM", "KYMCO", "YAMAHA"],
    type: ["ALL", "scooter", "sport", "adv", "touring", "naked", "classic", "electric"],
  },
  cases: {
    work: [
      "honda-ct125-brake-fluid",
      "gsr-frame-restoration",
      "vespa-gts300-major-service",
      "carburetor-maintenance",
      "valve-replacement",
    ],
  },
  booking: {
    service: [
      "maintenance",
      "repair",
      "emission-test",
      "used-bike-trade",
      "vespa-specialist",
      "insurance",
      "transport",
      "roadside",
      "two-stroke-overhaul",
    ],
  },
};
export function alternatePath(url: string, query?: Pick<URLSearchParams, "get">) {
  const en = isEnglish(url);
  const path = en ? url.slice(3) || "/" : url;
  const [, key, ...tail] = path.split("/");
  if (!Object.hasOwn(englishSections, key)) return null;
  if (tail.length && !/^\/(?:guide|journal)\/[a-z0-9-]{1,120}$|^\/(?:used-bikes\/u|new\/n)-[a-f0-9]{8,40}$/.test(path))
    return null;
  const params = new URLSearchParams();
  if (query && !tail.length)
    for (const [name, values] of Object.entries(filters[key] ?? {})) {
      const value = query.get(name);
      if (value && values.includes(value)) params.set(name, value);
    }
  return (en ? path : englishPath(path.slice(1))) + (params.size ? "?" + params : "");
}
export function paired(path: string, en = false) {
  const english = path === "/" ? "/en" : "/en" + path;
  return { canonical: en ? english : path, languages: { "zh-Hant": path, en: english } };
}
