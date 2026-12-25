// Booking persistence. Every rule that must hold under concurrency lives in one
// place per backend: the functions of 005_bookings.sql and 010_booking_records.sql,
// or the synchronous memory version below (development and tests only).
// tests/unit/booking-store.test.ts runs the same contract against both.
//
// Names, phones, bikes and notes are written to and read from the database in this
// file only, so they can be encrypted here later. Search would then need another
// way to match (docs/service-privacy.md).

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { brands } from "@/lib/data";
import { StoreError } from "@/lib/store/table";
import { bookingRef, PLACES_PER_SLOT, slotStart, taipeiDay, type BookingInput, type BookingStatus, type CustomerBooking, type SlotLoad } from "@/lib/booking";

export type NewBooking = BookingInput & { tokenHash: string; consentVersion: string };
export type AdminBooking = CustomerBooking & {
  notified: boolean;
  model: string;
  note: string;
  name: string;
  phone: string;
  createdAt: string;
  confirmedAt: string | null;
  closedAt: string | null;
  consentVersion: string;
  consentedAt: string;
};
export type BookingWeek = { received: number; confirmed: number; completed: number };
export type OwnerAction = "confirm" | "request_reschedule" | "complete" | "no_show" | "cancel" | "ack";
export type ChangeResult = {
  result: "ok" | "unchanged" | "stale" | "closed" | "same_slot" | "full" | "not_found";
  booking?: CustomerBooking | null;
};
export type EraseResult = { result: "ok" | "changed" | "not_found"; erased?: number };
/** `joins`: the new number already belongs to `others` visits, booked under `names`. Nothing was changed. */
export type CorrectResult = { result: "ok" | "changed" | "not_found" } | { result: "joins"; others: number; names: string[] };
export type CreateResult = { result: "created" | "duplicate" | "full"; booking?: CustomerBooking | null };

export interface BookingStore {
  /** `places` is there for tests only. */
  create(input: NewBooking, places?: number): Promise<CreateResult>;
  load(from: string, to: string): Promise<SlotLoad[]>;
  view(tokenHash: string): Promise<CustomerBooking | null>;
  reschedule(tokenHash: string, rev: number, date: string, time: string, places?: number): Promise<ChangeResult>;
  cancel(tokenHash: string): Promise<ChangeResult>;
  act(id: string, rev: number, action: OwnerAction): Promise<ChangeResult>;
  markNotified(id: string, rev: number): Promise<void>;
  list(): Promise<{ bookings: AdminBooking[]; week: BookingWeek }>;
  /** Customers with a visit that fits every word. Each is the list of all their visits, newest first. */
  search(query: string): Promise<{ customers: AdminBooking[][]; more: boolean }>;
  /** Every visit of the customer this booking belongs to; empty when there is none. */
  customer(id: string): Promise<AdminBooking[]>;
  /** Erases that customer. `visits` is how many the shop was looking at; if that changed, nothing happens. */
  erase(id: string, visits: number): Promise<EraseResult>;
  /** Name and phone on all visits of that customer, `visits` as above. `join`: how many visits of another customer may be joined. */
  correctCustomer(id: string, visits: number, to: Pick<BookingInput, "name" | "phone">, join?: number): Promise<CorrectResult>;
  /** Bike and note of this one visit. */
  correctVisit(id: string, visits: number, to: Pick<BookingInput, "model" | "note">): Promise<CorrectResult>;
}

/** Customers shown for one search. 010_booking_records.sql returns one more. */
const SEARCH_LIMIT = 20;
type Word = { text: string; brands: string[] };

/** A search as typed, as words the database can compare. "三陽" and "SYM" both mean the brand. */
function searchWords(query: string): Word[] {
  return query.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6).map((word) => {
    const text = word.slice(0, 40);
    return { text, brands: brands.filter((b) => b.nameCn === text || b.name.toLowerCase() === text).map((b) => b.id) };
  });
}

/** One spelling per phone number. The same rule as booking_phone_key() in 010_booking_records.sql. */
export const phoneKey = (phone: string) => phone.replace(/[^0-9]/g, "").replace(/^(00|002)?8860?(?=[0-9]{8,9}$)/, "0");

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
const visit = (r: Row): AdminBooking => ({
  ...pub(r), notified: r.notifiedRev === r.rev, model: r.model, note: r.note, name: r.name, phone: r.phone,
  createdAt: r.createdAt, confirmedAt: r.confirmedAt, closedAt: r.closedAt, consentVersion: r.consentVersion, consentedAt: r.createdAt,
});
const visitsOf = (key: string) =>
  [...rows().values()].filter((r) => !r.purged && phoneKey(r.phone) === key)
    .sort((a, b) => `${b.date}${b.time}${b.createdAt}`.localeCompare(`${a.date}${a.time}${a.createdAt}`));
const matches = (r: Row, { text, brands: named }: Word) => {
  const digits = /^[0-9+()#-]+$/.test(text) ? phoneKey(text) : "";
  return r.name.toLowerCase().includes(text) || r.model.toLowerCase().includes(text) || named.includes(r.brandId)
    || `HFD-${text.replace(/^hfd-?/, "")}`.toUpperCase() === bookingRef(r.id) || (digits.length >= 3 && phoneKey(r.phone).includes(digits));
};
/** Ended, or its time has started (unless the shop asked for a new time). */
const locked = (row: Row) => !isOpen(row.status) || (row.status !== "reschedule_requested" && slotStart(row.date, row.time) <= Date.now());

// Each method runs to completion without awaiting, so requests cannot interleave.
const memory: BookingStore = {
  async create(input, places = PLACES_PER_SLOT) {
    const same = [...rows().values()].find((r) => r.tokenHash === input.tokenHash);
    if (same) return { result: "duplicate", booking: pub(same) };
    if (held(input.date, input.time) >= places) return { result: "full" };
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
  async reschedule(tokenHash, rev, date, time, places = PLACES_PER_SLOT) {
    const row = byToken(tokenHash);
    if (!row) return { result: "not_found" };
    if (locked(row)) return { result: "closed", booking: pub(row) };
    const same = row.date === date && row.time === time;
    if (row.rev !== rev) return { result: same ? "unchanged" : "stale", booking: pub(row) };
    if (same) return { result: "same_slot", booking: pub(row) };
    if (held(date, time) >= places) return { result: "full", booking: pub(row) };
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
    const recent = new Date(Date.now() - 30 * DAY).toISOString();
    const all = [...rows().values()];
    return {
      bookings: all
        .filter((r) => !r.purged && (!r.closedAt || r.closedAt > recent || r.notifiedRev !== r.rev))
        .sort((a, b) => Number(isOpen(b.status)) - Number(isOpen(a.status)) || `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
        .map(visit),
      week: {
        received: all.filter((r) => r.createdAt >= since).length,
        confirmed: all.filter((r) => r.confirmedAt && r.confirmedAt >= since).length,
        completed: all.filter((r) => r.status === "completed" && r.closedAt! >= since).length,
      },
    };
  },
  async search(query) {
    const words = searchWords(query);
    const hits = [...rows().values()].filter((r) => !r.purged && words.length > 0 && words.every((w) => matches(r, w)));
    const keys = [...new Set(hits.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => phoneKey(r.phone)))];
    return { customers: keys.slice(0, SEARCH_LIMIT).map((key) => visitsOf(key).map(visit)), more: keys.length > SEARCH_LIMIT };
  },
  async customer(id) {
    const row = rows().get(id);
    return row && !row.purged ? visitsOf(phoneKey(row.phone)).map(visit) : [];
  },
  async erase(id, visits) {
    const row = rows().get(id);
    if (!row || row.purged) return { result: "not_found" };
    const all = visitsOf(phoneKey(row.phone));
    if (all.length !== visits) return { result: "changed" };
    for (const r of all)
      Object.assign(r, {
        purged: true, tokenHash: null, name: "", phone: "", model: "", note: "", rev: r.rev + 1,
        closedAt: r.closedAt ?? new Date().toISOString(), status: isOpen(r.status) ? "cancelled" : r.status,
      });
    return { result: "ok", erased: all.length };
  },
  async correctCustomer(id, visits, { name, phone }, join) {
    const row = rows().get(id);
    if (!row || row.purged) return { result: "not_found" };
    const all = visitsOf(phoneKey(row.phone));
    if (all.length !== visits) return { result: "changed" };
    const others = phoneKey(phone) === phoneKey(row.phone) ? [] : visitsOf(phoneKey(phone));
    if (others.length > 0 && join !== others.length) return { result: "joins", others: others.length, names: [...new Set(others.map((r) => r.name))].sort() };
    for (const r of all) Object.assign(r, { name, phone });
    return { result: "ok" };
  },
  async correctVisit(id, visits, { model, note }) {
    const row = rows().get(id);
    if (!row || row.purged) return { result: "not_found" };
    if (visitsOf(phoneKey(row.phone)).length !== visits) return { result: "changed" };
    Object.assign(row, { model, note });
    return { result: "ok" };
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

export class BookingStoreError extends StoreError {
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
    create: (b, places = PLACES_PER_SLOT) =>
      rpc("booking_create", {
        p_token_hash: b.tokenHash, p_date: b.date, p_time: b.time, p_service_id: b.serviceId, p_brand_id: b.brandId, p_model: b.model,
        p_note: b.note, p_name: b.name, p_phone: b.phone, p_consent_version: b.consentVersion, p_capacity: places,
      }),
    load: (from, to) => rpc("booking_load", { p_from: from, p_to: to }),
    view: (tokenHash) => rpc("booking_view", { p_token_hash: tokenHash }),
    reschedule: (tokenHash, rev, date, time, places = PLACES_PER_SLOT) =>
      rpc("booking_reschedule", { p_token_hash: tokenHash, p_rev: rev, p_date: date, p_time: time, p_capacity: places }),
    cancel: (tokenHash) => rpc("booking_cancel", { p_token_hash: tokenHash }),
    act: (id, rev, action) => rpc("booking_owner_act", { p_id: id, p_rev: rev, p_action: action }),
    markNotified: async (id, rev) => void (await rpc("booking_mark_notified", { p_id: id, p_rev: rev })),
    list: () => rpc("booking_admin_list"),
    async search(query) {
      const words = searchWords(query);
      const customers = words.length > 0 ? await rpc<AdminBooking[][]>("booking_search", { p_words: words }) : [];
      return { customers: customers.slice(0, SEARCH_LIMIT), more: customers.length > SEARCH_LIMIT };
    },
    customer: (id) => rpc("booking_customer", { p_id: id }),
    erase: (id, visits) => rpc("booking_erase", { p_id: id, p_visits: visits }),
    correctCustomer: (id, visits, { name, phone }, join) =>
      rpc("booking_correct_customer", { p_id: id, p_visits: visits, p_name: name, p_phone: phone, p_join: join ?? null }),
    correctVisit: (id, visits, { model, note }) => rpc("booking_correct_visit", { p_id: id, p_visits: visits, p_model: model, p_note: note }),
  };
}

/** For the owner's pages, where a missing database is an error to show. */
export function requireBookingStore(): BookingStore {
  const store = getBookingStore();
  if (!store) throw new StoreError("bookings");
  return store;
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
