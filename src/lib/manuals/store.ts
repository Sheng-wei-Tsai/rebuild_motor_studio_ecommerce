// What the shop adds to the library: its own licensed manuals, and what the
// source check saw. Official values are not here. They live in data/manuals and
// change only by a reviewed commit. tests/unit/manuals-store.test.ts runs one
// contract against both backends.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { CheckResult, Fingerprint, Outcome, ShopManual, SourceState } from "./types";

export type NewShopManual = Omit<ShopManual, "id" | "addedAt">;
export type SeenState = { id: string; result: CheckResult; seen: Fingerprint | null };
export type Confirmation = { id: string; changedAt: string | null; by: string; outcome: Outcome; note: string };

export interface ManualStore {
  shopManuals(): Promise<ShopManual[]>;
  addShopManual(input: NewShopManual): Promise<ShopManual>;
  removeShopManual(id: string): Promise<boolean>;
  states(): Promise<SourceState[]>;
  saveChecks(rows: SeenState[]): Promise<void>;
  /** "stale": the source moved again after the technician opened the page. */
  confirm(input: Confirmation): Promise<"ok" | "stale" | "not_found">;
}

export class ManualStoreError extends Error {
  name = "ManualStoreError";
}

// ---------------------------------------------------------------------------
// Memory backend (development and tests only)
// ---------------------------------------------------------------------------

declare global {
  var __hfdManuals: { shop: Map<string, ShopManual>; states: Map<string, SourceState> } | undefined;
}
const mem = () => (globalThis.__hfdManuals ??= { shop: new Map(), states: new Map() });
const sameSeen = (a: Fingerprint | null, b: Fingerprint | null) => (a?.sha256 && b?.sha256 ? a.sha256 === b.sha256 : JSON.stringify(a) === JSON.stringify(b));
const flags = (r: CheckResult) => r === "changed" || r === "missing";

const memory: ManualStore = {
  async shopManuals() {
    return [...mem().shop.values()].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  },
  async addShopManual(input) {
    const row = { ...input, id: randomUUID(), addedAt: new Date().toISOString() };
    mem().shop.set(row.id, row);
    return row;
  },
  async removeShopManual(id) {
    return mem().shop.delete(id);
  },
  async states() {
    return [...mem().states.values()].map((s) => ({ ...s }));
  },
  async saveChecks(rows) {
    const at = new Date().toISOString();
    for (const { id, result, seen } of rows) {
      const old = mem().states.get(id);
      const row: SourceState = old ?? {
        id, result, checkedAt: at, seen: null, accepted: null, acceptedAt: null, changedAt: null,
        confirmedAt: null, confirmedBy: null, outcome: null, note: null,
      };
      // A change that moves again is a new change: it must not be confirmed unseen.
      const again = flags(result) && (!row.changedAt || !sameSeen(row.seen, seen));
      const next = { ...row, result, checkedAt: at, changedAt: again ? at : row.changedAt };
      if (result === "ok" || flags(result)) next.seen = seen;
      if (result === "ok" && !row.changedAt) Object.assign(next, { accepted: seen, acceptedAt: at });
      mem().states.set(id, next);
    }
  },
  async confirm({ id, changedAt, by, outcome, note }) {
    const row = mem().states.get(id);
    if (!row) return "not_found";
    if (row.changedAt !== changedAt) return "stale";
    const at = new Date().toISOString();
    mem().states.set(id, { ...row, changedAt: null, accepted: row.seen, acceptedAt: at, confirmedAt: at, confirmedBy: by, outcome, note });
    return "ok";
  },
};

export const memoryManualStore = () => memory;

/** Test-only. */
export function resetMemoryManuals() {
  globalThis.__hfdManuals = undefined;
}

// ---------------------------------------------------------------------------
// Supabase backend (007_service_manuals.sql)
// ---------------------------------------------------------------------------

export function supabaseManualStore(url: string, key: string, fetchImpl?: typeof fetch): ManualStore {
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(fetchImpl ? { global: { fetch: fetchImpl } } : {}),
  });
  async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await db.rpc(name, args).abortSignal(AbortSignal.timeout(4000));
    // The database message can quote a private link, so only its code travels further.
    if (error) throw new ManualStoreError(`${name}: ${error.code || "unreachable"}`);
    return data as T;
  }
  return {
    shopManuals: () => rpc("manual_shop_list"),
    addShopManual: (m) =>
      rpc("manual_shop_add", { p_brand: m.brand, p_model: m.model, p_title: m.title, p_edition: m.edition, p_location: m.location, p_link: m.link, p_by: m.addedBy }),
    removeShopManual: (id) => rpc("manual_shop_remove", { p_id: id }),
    states: () => rpc("manual_states"),
    saveChecks: async (rows) => void (await rpc("manual_save_checks", { p_rows: rows })),
    confirm: (c) => rpc("manual_confirm", { p_source_id: c.id, p_changed_at: c.changedAt, p_by: c.by, p_outcome: c.outcome, p_note: c.note }),
  };
}

let cached: { key: string; store: ManualStore } | null = null;

/** Null in production without a database. The library itself still works. */
export function getManualStore(): ManualStore | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return process.env.NODE_ENV === "production" ? null : memory;
  if (cached?.key !== `${url}|${key}`) cached = { key: `${url}|${key}`, store: supabaseManualStore(url, key) };
  return cached.store;
}
