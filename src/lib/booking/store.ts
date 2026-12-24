// Booking persistence. Every rule that must hold under concurrency lives in one
// place per backend: 005_bookings.sql functions, or the synchronous memory
// version below (development and tests only). tests/unit/booking-store.test.ts
// runs the same contract against both.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { slotStart, taipeiDay, type BookingInput, type BookingStatus, type CustomerBooking, type SlotLoad } from "@/lib/booking";

export type NewBooking = BookingInput & { tokenHash: string; consentVersion: string };
export type AdminBooking = CustomerBooking & {
  notified: boolean;
  model: string;
  note: string;
  name: string;
  phone: string;
  createdAt: string;
};
export type BookingWeek = { received: number; confirmed: number; completed: number };
export type OwnerAction = "confirm" | "request_reschedule" | "complete" | "no_show" | "cancel" | "ack";
export type ChangeResult = {
  result: "ok" | "unchanged" | "stale" | "closed" | "same_slot" | "full" | "not_found";
  booking?: CustomerBooking | null;
};
export type CreateResult = { result: "created" | "duplicate" | "full"; booking?: CustomerBooking | null };

export interface BookingStore {
  create(input: NewBooking, capacity: number): Promise<CreateResult>;
  load(from: string, to: string): Promise<SlotLoad[]>;
  view(tokenHash: string): Promise<CustomerBooking | null>;
  reschedule(tokenHash: string, rev: number, date: string, time: string, capacity: number): Promise<ChangeResult>;
  cancel(tokenHash: string): Promise<ChangeResult>;
  act(id: string, rev: number, action: OwnerAction): Promise<ChangeResult>;
  markNotified(id: string, rev: number): Promise<void>;
  list(): Promise<{ bookings: AdminBooking[]; week: BookingWeek }>;
  purge(days: number): Promise<number>;
}

/** Days after the appointment date that the customer's link keeps working. */
const LINK_DAYS = 7;
const DAY = 86_400_000;

export const OWNER_ACTIONS: Record<OwnerAction, { from: BookingStatus[]; to: BookingStatus | null }> = {
  confirm: { from: ["pending"], to: "confirmed" },
  request_reschedule: { from: ["pending", "confirmed"], to: "reschedule_requested" },
  complete: { from: ["confirmed"], to: "completed" },
  no_show: { from: ["confirmed"], to: "no_show" },
  cancel: { from: ["pending", "confirmed", "reschedule_requested"], to: "cancelled" },
  ack: { from: [], to: null },
};

// ---------------------------------------------------------------------------
// Memory backend
// ---------------------------------------------------------------------------

type Row = Omit<NewBooking, "tokenHash"> & {
  id: string;
  rev: number;
  status: BookingStatus;
  tokenHash: string | null;
  notifiedRev: number;
  createdAt: string;
  confirmedAt: string | null;
  closedAt: string | null;
  purged: boolean;
};

declare global {
  var __hfdBookings: Map<string, Row> | undefined;
}
const rows = () => (globalThis.__hfdBookings ??= new Map());

const pub = ({ id, rev, status, date, time, serviceId, brandId }: Row): CustomerBooking => ({ id, rev, status, date, time, serviceId, brandId });
const holds = (row: Row) => row.status !== "cancelled" && row.status !== "reschedule_requested";
const held = (date: string, time: string) => [...rows().values()].filter((r) => holds(r) && r.date === date && r.time === time).length;
const isOpen = (status: BookingStatus) => status === "pending" || status === "confirmed" || status === "reschedule_requested";
const byToken = (tokenHash: string) => {
  const oldest = taipeiDay(new Date(Date.now() - LINK_DAYS * DAY));
  return [...rows().values()].find((r) => r.tokenHash === tokenHash && r.date >= oldest);
};
/** Ended, or its time has started (unless the shop asked for a new time). */
const locked = (row: Row) => !isOpen(row.status) || (row.status !== "reschedule_requested" && slotStart(row.date, row.time) <= Date.now());

// Each method runs to completion without awaiting, so requests cannot interleave.
const memory: BookingStore = {
  async create(input, capacity) {
    const same = [...rows().values()].find((r) => r.tokenHash === input.tokenHash);
    if (same) return { result: "duplicate", booking: pub(same) };
    if (held(input.date, input.time) >= capacity) return { result: "full" };
    const row: Row = {
      ...input, id: randomUUID(), rev: 1, status: "pending", notifiedRev: 0,
      createdAt: new Date().toISOString(), confirmedAt: null, closedAt: null, purged: false,
    };
    rows().set(row.id, row);
    return { result: "created", booking: pub(row) };
  },
  async load(from, to) {
    const counts = new Map<string, SlotLoad>();
    for (const row of rows().values()) {
      if (!holds(row) || row.date < from || row.date > to) continue;
      const key = `${row.date} ${row.time}`;
      counts.set(key, { date: row.date, time: row.time, held: (counts.get(key)?.held ?? 0) + 1 });
    }
    return [...counts.values()];
  },
  async view(tokenHash) {
    const row = byToken(tokenHash);
    return row ? pub(row) : null;
  },
  async reschedule(tokenHash, rev, date, time, capacity) {
    const row = byToken(tokenHash);
    if (!row) return { result: "not_found" };
    if (locked(row)) return { result: "closed", booking: pub(row) };
    const same = row.date === date && row.time === time;
    if (row.rev !== rev) return { result: same ? "unchanged" : "stale", booking: pub(row) };
    if (same) return { result: "same_slot", booking: pub(row) };
    if (held(date, time) >= capacity) return { result: "full", booking: pub(row) };
    Object.assign(row, { date, time, status: "pending", rev: rev + 1 });
    return { result: "ok", booking: pub(row) };
  },
  async cancel(tokenHash) {
    const row = byToken(tokenHash);
    if (!row) return { result: "not_found" };
    if (row.status === "cancelled") return { result: "unchanged", booking: pub(row) };
    if (locked(row)) return { result: "closed", booking: pub(row) };
    Object.assign(row, { status: "cancelled", rev: row.rev + 1, closedAt: new Date().toISOString() });
    return { result: "ok", booking: pub(row) };
  },
  async act(id, rev, action) {
    const row = rows().get(id);
    if (!row || row.purged) return { result: "not_found" };
    if (row.rev !== rev) return { result: "stale", booking: pub(row) };
    const { from, to } = OWNER_ACTIONS[action];
    if (to && row.status !== to && !from.includes(row.status)) return { result: "closed", booking: pub(row) };
    const changed = to !== null && row.status !== to;
    row.notifiedRev = row.rev; // the shop has clearly seen it
    if (changed) {
      const now = new Date().toISOString();
      row.status = to;
      if (to === "confirmed") row.confirmedAt = now;
      if (!isOpen(to)) row.closedAt = now;
    }
    return { result: changed ? "ok" : "unchanged", booking: pub(row) };
  },
  async markNotified(id, rev) {
    const row = rows().get(id);
    if (row?.rev === rev) row.notifiedRev = rev;
  },
  async list() {
    const since = new Date(Date.now() - 7 * DAY).toISOString();
    const all = [...rows().values()];
    return {
      bookings: all
        .filter((r) => !r.purged)
        .sort((a, b) => Number(isOpen(b.status)) - Number(isOpen(a.status)) || `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
        .map((r) => ({ ...pub(r), notified: r.notifiedRev === r.rev, model: r.model, note: r.note, name: r.name, phone: r.phone, createdAt: r.createdAt })),
      week: {
        received: all.filter((r) => r.createdAt >= since).length,
        confirmed: all.filter((r) => r.confirmedAt && r.confirmedAt >= since).length,
        completed: all.filter((r) => r.status === "completed" && r.closedAt! >= since).length,
      },
    };
  },
  async purge(days) {
    const cutoff = Date.now() - days * DAY;
    const due = [...rows().values()].filter((r) => !r.purged && (r.closedAt ? Date.parse(r.closedAt) : slotStart(r.date, r.time)) < cutoff);
    for (const row of due) Object.assign(row, { purged: true, tokenHash: null, name: "", phone: "", model: "", note: "" });
    return due.length;
  },
};

export const memoryBookingStore = () => memory;

/** Test-only. */
export function resetMemoryBookings() {
  globalThis.__hfdBookings = undefined;
}

// ---------------------------------------------------------------------------
// Supabase backend
// ---------------------------------------------------------------------------

export class BookingStoreError extends Error {
  name = "BookingStoreError";
}

export function supabaseBookingStore(url: string, key: string, fetchImpl?: typeof fetch): BookingStore {
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(fetchImpl ? { global: { fetch: fetchImpl } } : {}),
  });
  async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await db.rpc(name, args).abortSignal(AbortSignal.timeout(4000));
    // The database message can quote a row, so only its code travels further.
    if (error) throw new BookingStoreError(`${name}: ${error.code || "unreachable"}`);
    return data as T;
  }
  return {
    create: (b, capacity) =>
      rpc("booking_create", {
        p_token_hash: b.tokenHash, p_date: b.date, p_time: b.time, p_service_id: b.serviceId, p_brand_id: b.brandId, p_model: b.model,
        p_note: b.note, p_name: b.name, p_phone: b.phone, p_consent_version: b.consentVersion, p_capacity: capacity,
      }),
    load: (from, to) => rpc("booking_load", { p_from: from, p_to: to }),
    view: (tokenHash) => rpc("booking_view", { p_token_hash: tokenHash }),
    reschedule: (tokenHash, rev, date, time, capacity) =>
      rpc("booking_reschedule", { p_token_hash: tokenHash, p_rev: rev, p_date: date, p_time: time, p_capacity: capacity }),
    cancel: (tokenHash) => rpc("booking_cancel", { p_token_hash: tokenHash }),
    act: (id, rev, action) => rpc("booking_owner_act", { p_id: id, p_rev: rev, p_action: action }),
    markNotified: async (id, rev) => void (await rpc("booking_mark_notified", { p_id: id, p_rev: rev })),
    list: () => rpc("booking_admin_list"),
    purge: (days) => rpc("booking_purge", { p_days: days }),
  };
}

let cached: { key: string; store: BookingStore } | null = null;

/** Null in production without a database: memory would silently lose bookings. */
export function getBookingStore(): BookingStore | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return process.env.NODE_ENV === "production" ? null : memory;
  if (cached?.key !== `${url}|${key}`) cached = { key: `${url}|${key}`, store: supabaseBookingStore(url, key) };
  return cached.store;
}
