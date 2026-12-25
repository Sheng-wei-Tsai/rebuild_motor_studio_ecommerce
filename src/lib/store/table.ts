// A small table interface with two backends, so every store below it is written
// once: Supabase in production, process memory in development and tests.
//
// The only concurrency tools are the ones both backends really have:
//   insert()  -> false when a unique key already exists
//   update()  -> applies only to rows matching the condition, and returns them
// Anything that must happen exactly once is built from those two.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Test = { in: readonly unknown[] } | { lt: unknown } | { gt: unknown } | { not: unknown };
export type Where<R> = { [K in keyof R]?: R[K] | null | Test };
type Options<R> = { order?: keyof R & string; ascending?: boolean; limit?: number; /** Milliseconds before giving up. */ patience?: number };

export interface Table<R> {
  find(where: Where<R>, options?: Options<R>): Promise<R[]>;
  insert(row: R): Promise<boolean>;
  update(where: Where<R>, patch: Partial<R>): Promise<R[]>;
  remove(where: Where<R>): Promise<void>;
}

export type Unique<R> = (keyof R & string)[][];

const isTest = (v: unknown): v is Test => typeof v === "object" && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);
/** Timestamps compare as instants: Postgres writes them differently from toISOString(). */
const rank = (v: unknown) => (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : (v as number));

function matches<R>(row: R, where: Where<R>): boolean {
  return Object.entries(where).every(([key, want]) => {
    const have = row[key as keyof R];
    if (!isTest(want)) return same(have, want);
    if ("in" in want) return want.in.includes(have);
    if ("not" in want) return !same(have, want.not);
    if (have === null || have === undefined) return false;
    return "lt" in want ? rank(have) < rank(want.lt) : rank(have) > rank((want as { gt: unknown }).gt);
  });
}

const memory = globalThis as typeof globalThis & { __hfdTables?: Map<string, object[]> };

/** Test-only: forget everything the memory backend holds. */
export function resetMemoryTables() {
  memory.__hfdTables = undefined;
}

export function memoryTable<R extends object>(name: string, unique: Unique<R>): Table<R> {
  const rows = () => {
    const all = (memory.__hfdTables ??= new Map());
    if (!all.has(name)) all.set(name, []);
    return all.get(name) as R[];
  };
  const clashes = (row: R, others: R[]) =>
    unique.some((keys) => keys.every((k) => row[k] !== null && row[k] !== undefined) && others.some((o) => keys.every((k) => o[k] === row[k])));
  return {
    async find(where, { order, ascending = true, limit = 500 } = {}) {
      const found = rows().filter((r) => matches(r, where));
      if (order) found.sort((a, b) => (rank(a[order]) < rank(b[order]) ? -1 : 1) * (ascending ? 1 : -1));
      return structuredClone(found.slice(0, limit));
    },
    async insert(row) {
      if (clashes(row, rows())) return false;
      rows().push(structuredClone(row));
      return true;
    },
    async update(where, patch) {
      const found = rows().filter((r) => matches(r, where));
      for (const r of found) Object.assign(r, structuredClone(patch));
      return structuredClone(found);
    },
    async remove(where) {
      const kept = rows().filter((r) => !matches(r, where));
      memory.__hfdTables!.set(name, kept);
    },
  };
}

export class StoreError extends Error {
  constructor(table: string, readonly code?: string) {
    // The database's own message can repeat row contents, so it is not kept.
    super(`store unavailable: ${table}${code ? ` (${code})` : ""}`);
    this.name = "StoreError";
  }
}

export function supabaseTable<R extends object>(db: SupabaseClient, name: string): Table<R> {
  // Loosely typed on purpose: the filter builder's generics need a generated schema.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter = (query: any, where: Where<R>) => {
    for (const [key, want] of Object.entries(where)) {
      if (want === undefined) continue;
      if (!isTest(want)) query = want === null ? query.is(key, null) : query.eq(key, want);
      else if ("in" in want) query = query.in(key, want.in);
      else if ("not" in want) query = want.not === null ? query.not(key, "is", null) : query.neq(key, want.not);
      else if ("lt" in want) query = query.lt(key, want.lt);
      else query = query.gt(key, (want as { gt: unknown }).gt);
    }
    return query.abortSignal(AbortSignal.timeout(6000));
  };
  return {
    async find(where, { order, ascending = true, limit = 500, patience = 6000 } = {}) {
      let query = filter(db.from(name).select("*"), where).abortSignal(AbortSignal.timeout(patience));
      if (order) query = query.order(order, { ascending });
      const { data, error } = await query.limit(limit);
      if (error || !Array.isArray(data)) throw new StoreError(name, error?.code);
      return data;
    },
    async insert(row) {
      const { error } = await db.from(name).insert(row as never).abortSignal(AbortSignal.timeout(6000));
      if (!error) return true;
      if (error.code === "23505") return false;
      throw new StoreError(name, error.code);
    },
    async update(where, patch) {
      const { data, error } = await filter(db.from(name).update(patch as never), where).select("*");
      if (error || !Array.isArray(data)) throw new StoreError(name, error?.code);
      return data;
    },
    async remove(where) {
      const { error } = await filter(db.from(name).delete(), where);
      if (error) throw new StoreError(name, error.code);
    },
  };
}

let client: { key: string; db: SupabaseClient } | null = null;

/** The server's database, or null when the site runs on process memory. */
export function database(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (client?.key !== `${url}|${key}`)
    client = { key: `${url}|${key}`, db: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
  return client.db;
}

/** Calls a database function, for what must be decided and changed in one step. */
export async function databaseCall<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const db = database();
  if (!db) throw new StoreError(name, "no database");
  const { data, error } = await db.rpc(name, args).abortSignal(AbortSignal.timeout(6000));
  if (error) throw new StoreError(name, error.code);
  return data as T;
}

/** Picks the backend on every call, so tests and env changes take effect at once. */
export function table<R extends object>(name: string, unique: Unique<R>): Table<R> {
  const local = memoryTable<R>(name, unique);
  const pick = () => {
    const db = database();
    if (db) return supabaseTable<R>(db, name);
    // Memory is lost on every deploy: fine for a developer, never for the shop.
    if (process.env.NODE_ENV === "production") throw new StoreError(name, "no database");
    return local;
  };
  return {
    find: async (...a) => pick().find(...a),
    insert: async (...a) => pick().insert(...a),
    update: async (...a) => pick().update(...a),
    remove: async (...a) => pick().remove(...a),
  };
}
