import { clientKey, createRateLimiter } from "@/lib/check/rate-limit";
import { acceptsDemo } from "@/lib/demo-request";
import { recordMarketingEvent } from "@/lib/marketing/event-store";
import { isMarketingEvent, normalizeChannel } from "@/lib/marketing/utm";

const MAX_BODY = 256;
const allow = createRateLimiter({ limit: 30, windowMs: 60_000, maxKeys: 5000 });
const empty = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

/** Adds one to today's total for an allowlisted channel and event. Nothing else is read, stored or logged. */
export async function POST(request: Request) {
  if (!acceptsDemo(request)) return empty(403);
  if (!allow(clientKey(request))) return empty(429);
  if (Number(request.headers.get("content-length")) > MAX_BODY) return empty(400);
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY) return empty(400);
  let body: { channel?: unknown; event?: unknown } | null;
  try {
    body = JSON.parse(text);
  } catch {
    return empty(400);
  }
  if (!isMarketingEvent(body?.event)) return empty(400);
  try {
    await recordMarketingEvent({ channel: normalizeChannel(body.channel), event: body.event });
    return empty(204);
  } catch {
    return empty(503);
  }
}
