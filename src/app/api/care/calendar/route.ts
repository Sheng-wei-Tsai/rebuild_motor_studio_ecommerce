import { careIcs, careItem, inRange } from "@/lib/care-calendar";
import { taipeiDay } from "@/lib/booking";
import { siteUrl } from "@/lib/site";

/** One reminder as a calendar file. It receives the item and the day, never the mileage, and keeps neither. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const english = query.get("lang") === "en";
  const item = careItem(query.get("item"));
  const date = query.get("date");
  const now = new Date();
  if (!item || !inRange(date, taipeiDay(now)))
    return Response.json({ error: english ? "Choose a date from tomorrow through the next two years." : "請選擇項目，日期限明天起兩年內。" }, { status: 400, headers: { "cache-control": "no-store" } });
  const channel = query.get("from") === "line" ? "line" : "direct";
  return new Response(careIcs({ english, item, date, base: siteUrl(), channel }, now), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="haofada-${item.id}-${date}.ics"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
