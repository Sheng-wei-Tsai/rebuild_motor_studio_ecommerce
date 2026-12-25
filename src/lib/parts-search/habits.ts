import { redactPersonal } from "@/lib/check/redact";
import { fold } from "./fold";

// What this shop often uses, kept on the device only: part numbers, and words that found
// something. No bike of a customer, no price, no name. A word that looks like a phone number
// or a plate is never kept. Old use fades, so last month counts more than last year.

export type Use = [score: number, day: number];
export type Habits = { words: Record<string, Use>; parts: Record<string, Use>; pins: string[] };

export const KEEP = { words: 60, parts: 200, pins: 20 };
export const HALF_LIFE_DAYS = 45;
export const noHabits = (): Habits => ({ words: {}, parts: {}, pins: [] });

const day = (now: number) => Math.round(now / 864_000) / 100;
/** What a use from an earlier day is worth now. */
export const worth = ([score, at]: Use, now: number) => score * 2 ** (Math.min(0, at - day(now)) / HALF_LIFE_DAYS);

/** Most used first. All fade at the same rate, so the order does not depend on today. */
export function topUses(uses: Record<string, Use>): string[] {
  const size = ([score, at]: Use) => Math.log2(score) + at / HALF_LIFE_DAYS;
  return Object.keys(uses).sort((a, b) => size(uses[b]) - size(uses[a]));
}

function add(uses: Record<string, Use>, key: string, now: number, most: number): Record<string, Use> {
  const next = { ...uses, [key]: [Math.round(((uses[key] ? worth(uses[key], now) : 0) + 1) * 1000) / 1000, day(now)] as Use };
  const keys = topUses(next);
  // The newest word always stays, or a full list could never learn anything.
  for (const old of keys.slice(most)) if (old !== key) delete next[old];
  if (Object.keys(next).length > most) delete next[keys.filter((k) => k !== key).at(-1)!];
  return next;
}

/** Looser than redactPersonal on purpose: a word that is not remembered costs nothing. */
export function looksPersonal(text: string): boolean {
  const folded = fold(text);
  return redactPersonal(text).includes("已隱藏］") || redactPersonal(folded).includes("已隱藏］") || /\d{7}|@/.test(folded);
}

export function countWord(habits: Habits, text: string, now: number): Habits {
  const word = text.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!word || word.length > 20 || looksPersonal(word)) return habits;
  // "gp125" and "GP 125" are one word: the spelling used last is the one shown.
  const same = Object.keys(habits.words).find((w) => w !== word && fold(w) === fold(word));
  const words = { ...habits.words };
  if (same) {
    words[word] = words[same];
    delete words[same];
  }
  return { ...habits, words: add(words, word, now, KEEP.words) };
}

/** `key` is a brand and part number from the catalogue, see partRef. */
export const countPart = (habits: Habits, key: string, now: number): Habits => ({ ...habits, parts: add(habits.parts, key, now, KEEP.parts) });

export const togglePin = (habits: Habits, key: string): Habits => ({
  ...habits,
  pins: habits.pins.includes(key) ? habits.pins.filter((k) => k !== key) : [key, ...habits.pins].slice(0, KEEP.pins),
});

/**
 * How much the shop uses each part. `history` is for counts from elsewhere, such as imported
 * work orders: the same keys, any positive number. They are added, never written to the device.
 */
export function shopUse(habits: Habits, now: number, history: Record<string, number> = {}): Map<string, number> {
  const use = new Map(Object.entries(history));
  for (const [key, u] of Object.entries(habits.parts)) use.set(key, (use.get(key) ?? 0) + worth(u, now));
  habits.pins.forEach((key, i) => use.set(key, 1e9 - i));
  return use;
}

/** Part ids for `Options.order`: most used first, then by `rank`, then the catalogue's order. */
export function orderBy(parts: { id: number; key: string }[], use: Map<string, number>, rank: (id: number) => number = () => 0): number[] {
  const of = parts.map((p) => [p.id, use.get(p.key) ?? 0, rank(p.id)] as const);
  return of.sort((a, b) => b[1] - a[1] || a[2] - b[2] || a[0] - b[0]).map(([id]) => id);
}

// ---- On the device -------------------------------------------------------------

export const HABITS_KEY = "hfd-parts-habits";

const isUse = (v: unknown): v is Use => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0);
const uses = (v: unknown, most: number) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, u]) => isUse(u)).slice(0, most)) as Record<string, Use>;

/** Whatever is stored, the result is usable and within the limits. */
export function readHabits(text: string | null): Habits {
  try {
    const all = JSON.parse(text ?? "") as Partial<Record<keyof Habits, unknown>>;
    return {
      words: Object.fromEntries(Object.entries(uses(all.words, KEEP.words)).filter(([w]) => !looksPersonal(w))),
      parts: uses(all.parts, KEEP.parts),
      pins: Array.isArray(all.pins) ? all.pins.filter((p) => typeof p === "string").slice(0, KEEP.pins) : [],
    };
  } catch {
    return noHabits();
  }
}
