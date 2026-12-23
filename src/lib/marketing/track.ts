// Browser side of the anonymous counter. The channel lives in this tab's memory
// only: no cookie, no localStorage, and nothing but two allowlisted words is sent.

import { normalizeChannel, type Channel, type MarketingEvent } from "./utm";

let landed: Channel = "direct";

export function captureChannel(search: string) {
  const source = new URLSearchParams(search).get("utm_source");
  if (source !== null) landed = normalizeChannel(source);
}

/** Fire and forget. Never delays or blocks the link the visitor tapped. */
export function trackMarketing(event: MarketingEvent) {
  try {
    captureChannel(window.location.search);
    void fetch("/api/marketing/event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ channel: landed, event }),
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  } catch {
    // Counting is optional; the visitor's action is not.
  }
}
