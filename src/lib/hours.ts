import { shopInfo } from "@/lib/data";

/** "09:30-20:00" set with an en dash, as opening hours are printed. */
export const hours = (value: string) => value.replace("-", "–");

export const HOURS: [string, string][] = [
  ["週一至週五", hours(shopInfo.hoursWeekday)],
  ["週六", hours(shopInfo.hoursSaturday)],
  ["週日", hours(shopInfo.hoursSunday)],
];

/** Directions by name and address. The stored coordinates are only rounded to about 100 m. */
export const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${shopInfo.nameCn} ${shopInfo.addressCn}`)}`;
