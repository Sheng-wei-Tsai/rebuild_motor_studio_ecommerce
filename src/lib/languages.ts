export const englishSections = {
  "": "Scooter repair in Tianmu",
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
export const englishPath = (key: string) => key ? "/en/" + key : "/en";

export function alternatePath(url: string) {
  if (isEnglish(url)) return url.slice(3) || "/";
  const key = url.split("/")[1];
  // Never pass along a private booking link or a customer query string.
  if (url.startsWith("/booking/")) return null;
  return Object.hasOwn(englishSections, key) ? englishPath(key) : null;
}
