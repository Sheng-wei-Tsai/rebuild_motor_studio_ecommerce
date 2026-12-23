// Aggregate marketing counters: one number per (Taipei date, channel, event).
// Supabase when configured, otherwise this process's memory (lost on restart).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { taipeiDate } from "@/lib/journal/types";
import { CHANNELS, EVENTS, type Channel, type MarketingEvent } from "./utm";

export const SUMMARY_DAYS = 30;

type Row = { event_date: string; channel: string; event: string; count: number };
export type MarketingSummary = {
  days: number;
  since: string;
  storage: "supabase" | "memory";
  channels: { channel: Channel; total: number; counts: Record<MarketingEvent, number> }[];
};

const g = globalThis as typeof globalThis & { __hfdMarketingEvents?: Map<string, Row> };
const memory = () => (g.__hfdMarketingEvents ??= new Map());

let client: { key: string; db: SupabaseClient } | null = null;
function database(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (client?.key !== `${url}|${key}`)
    client = { key: `${url}|${key}`, db: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
  return client.db;
}

const sinceDate = (now: Date) => taipeiDate(new Date(now.getTime() - (SUMMARY_DAYS - 1) * 86_400_000));

export async function recordMarketingEvent({ channel, event }: { channel: Channel; event: MarketingEvent }, now = new Date()) {
  const db = database();
  if (db) {
    const { error } = await db.rpc("record_marketing_event", { p_channel: channel, p_event: event });
    if (error) throw new Error(`marketing store: ${error.message}`);
    return;
  }
  const rows = memory();
  const oldest = sinceDate(now);
  for (const [key, row] of rows) if (row.event_date < oldest) rows.delete(key);
  const date = taipeiDate(now);
  const key = `${date}|${channel}|${event}`;
  const row = rows.get(key);
  if (row) row.count += 1;
  else rows.set(key, { event_date: date, channel, event, count: 1 });
}

export async function summarizeMarketingEvents(now = new Date()): Promise<MarketingSummary> {
  const since = sinceDate(now);
  const db = database();
  let rows: Row[];
  if (db) {
    // At most 30 days x 6 channels x 5 events = 900 rows, under the API's 1,000 row page.
    const { data, error } = await db.from("marketing_channel_events").select("event_date,channel,event,count").gte("event_date", since);
    if (error) throw new Error(`marketing store: ${error.message}`);
    rows = data;
  } else rows = [...memory().values()].filter((r) => r.event_date >= since);

  const channels = CHANNELS.map((channel) => {
    const counts = Object.fromEntries(
      EVENTS.map((event) => [event, rows.reduce((n, r) => (r.channel === channel && r.event === event ? n + Number(r.count) : n), 0)]),
    ) as Record<MarketingEvent, number>;
    return { channel, counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
  });
  return { days: SUMMARY_DAYS, since, storage: db ? "supabase" : "memory", channels };
}

/** Test-only. */
export function resetMemoryMarketingStore() {
  g.__hfdMarketingEvents = undefined;
}
