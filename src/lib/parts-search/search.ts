// Searching the parts catalogue in the browser. A part number is found by its number or its
// name, together with words for a bike it is listed for: "迪爵 火星塞".
//
//  * Every word must be found, in the number, the name, or the bike of one and the same row.
//  * Ranking: the whole number or name, then its beginning, then a piece of it. Within each,
//    the order the page asks for (the shop's own use first), then the catalogue's.

import { fold } from "./fold";
import { buildGrams, eachText, LINE, type Grams } from "./grams";
import { pageUrl, type Pack } from "./pack";
import { ALSO } from "./words";

export const BRANDS = { SYM: "三陽", KYMCO: "光陽", YAMAHA: "山葉", SUZUKI: "台鈴" } as const;
export type Brand = keyof typeof BRANDS;

/** One part number with one name. The same number under two names is two of these. */
export type Part = { id: number; key: string; brand: string; partNo: string; item: string };
export type Place = { id: number; brand: string; model: string; series: string; source: string };
export type Listing = { place: Place; url: string };

export type Catalog = {
  parts: Part[];
  places: Place[];
  /** Ids of the parts listed for a place. */
  partsOf: number[][];
  /** Every row of a part, in the catalogue's order. */
  listings: (part: number) => Listing[];
  partText: Grams;
  placeText: Grams;
  /** Folded, for the ranking: the number, the name, and the name without a note in brackets. */
  names: [string, string, string][];
};

/** Brand and number: the same part in the stock ledger, whatever its name. */
export const partRef = (brand: string, partNo: string) => `${brand}:${partNo.toUpperCase()}`;

export type ExtraPart = { brand: string; partNo: string; item: string; words?: string };

/** `extra` are parts without a bike, such as old numbers that only the shop's ledger still has. */
export function openCatalog(pack: Pack, extra: ExtraPart[] = []): Catalog {
  const places = pack.places.map(([brand, source, model, series], id): Place => ({ id, brand: pack.brands[brand], model, series, source: pack.sources[source] }));
  const partsOf: number[][] = places.map(() => []);
  const parts = pack.parts.map(([b, partNo, item, rows], id): Part => {
    for (let i = 0; i < rows.length; i += 3) if (partsOf[rows[i]].at(-1) !== id) partsOf[rows[i]].push(id);
    return { id, key: partRef(pack.brands[b], partNo), brand: pack.brands[b], partNo, item: pack.items[item] };
  });
  const texts = parts.map((p) => fold(p.partNo) + LINE + fold(p.item));
  for (const { brand, partNo, item, words = "" } of extra) {
    parts.push({ id: parts.length, key: partRef(brand, partNo), brand, partNo, item });
    texts.push([partNo, item, brand + LINE + (BRANDS[brand as Brand] ?? ""), words].map((t) => t.split(LINE).map(fold).join(LINE)).join(LINE));
  }
  return {
    parts, places, partsOf,
    listings: (part) => {
      const rows = pack.parts[part]?.[3] ?? [];
      return Array.from({ length: rows.length / 3 }, (_, i) => ({ place: places[rows[i * 3]], url: pageUrl(pack.urls[rows[i * 3 + 1]], rows[i * 3 + 2]) }));
    },
    partText: buildGrams(texts),
    names: parts.map((p) => [fold(p.partNo), fold(p.item), fold(p.item.replace(/[（(].*/, ""))]),
    placeText: buildGrams(places.map((p) => [p.brand, BRANDS[p.brand as Brand] ?? "", p.series, p.model, p.source].map(fold).join(LINE))),
  };
}

// ---- What was typed ----------------------------------------------------------

/** `any`: the word itself, then the catalogue's words for it. One of them must be found. */
export type Term = { any: string[]; also: string[] };

/** Bopomofo is never printed in the catalogue: it is a syllable that is still being typed. */
const HALF_TYPED = /[\u02c7\u02ca\u02cb\u02d9\u3105-\u312f\u31a0-\u31bf]+/g;
export const MAX_TERMS = 30;

const readTerm = (text: string): Term => {
  const also = ALSO.get(text) ?? [];
  return { any: [text, ...also.map((a) => a.text)], also: also.map((a) => a.shown) };
};
export const readTerms = (text: string): Term[] =>
  text.replace(HALF_TYPED, "").split(/\s+/).map(fold).filter(Boolean).slice(0, MAX_TERMS).map(readTerm);

export const inText = (text: string, terms: Term[]) => terms.every((t) => t.any.some((w) => text.includes(w)));

// ---- Searching ---------------------------------------------------------------

export type Options = {
  /** Only parts listed for one of these places; the words are then looked for in the parts alone. */
  places?: number[];
  /** Only rows of these places, where the bike's own words count too. For a work order. */
  at?: number[];
  /** Only the parts marked 1. */
  keep?: Uint8Array;
  /** All part ids, best first. Without it, the catalogue's order. */
  order?: ArrayLike<number>;
  /** At least one word must be in the part itself, so a bike's name alone does not list all its parts. */
  partWord?: boolean;
};
export type Found = { ids: number[]; terms: Term[]; /** How many of `ids`, from the start, match as a whole number or name. */ exact: number };

const WHOLE = 1, START = 2, PIECE = 3;

const fit = ([number, item, plain]: [string, string, string], word: string) =>
  word === number || word === plain || word === item ? WHOLE : number.startsWith(word) || item.startsWith(word) ? START : PIECE;

function run(cat: Catalog, terms: Term[], { places, at, keep, order, partWord }: Options): Found {
  const n = cat.parts.length;
  const need = 2 ** terms.length - 1;
  const has = new Uint32Array(n); // a bit for each word found in the part
  const worst = new Uint8Array(n); // how its least fitting word fits
  const now = new Uint8Array(n);
  terms.forEach(({ any }, t) => {
    const bit = 2 ** t;
    const touched: number[] = [];
    for (const word of any) eachText(cat.partText, word, (id) => {
      const how = fit(cat.names[id], word);
      if (!(has[id] & bit)) {
        has[id] |= bit;
        now[id] = how;
        touched.push(id);
      } else if (how < now[id]) now[id] = how;
    });
    for (const id of touched) if (now[id] > worst[id]) worst[id] = now[id];
  });

  const hit = new Uint8Array(n);
  if (places) {
    for (const place of places) for (const id of cat.partsOf[place]) if (has[id] === need) hit[id] = 1;
  } else {
    if (!at) for (let id = 0; id < n; id++) if (has[id] === need) hit[id] = 1;
    const placeHas = new Uint32Array(cat.places.length);
    terms.forEach(({ any }, t) => {
      for (const word of any) eachText(cat.placeText, word, (id) => { placeHas[id] |= 2 ** t; });
    });
    const look = (place: number) => {
      const bits = placeHas[place];
      if (bits || at) for (const id of cat.partsOf[place]) if ((has[id] | bits) >>> 0 === need && (!partWord || has[id])) hit[id] = 1;
    };
    if (at) at.forEach(look);
    else for (let place = 0; place < placeHas.length; place++) look(place);
  }

  const byFit: number[][] = [[], [], []];
  for (let i = 0; i < n; i++) {
    const id = order ? order[i] : i;
    if (hit[id] && (!keep || keep[id])) byFit[(worst[id] || PIECE) - 1].push(id);
  }
  return { ids: byFit.flat(), terms, exact: terms.length ? byFit[0].length : 0 };
}

const HAN = /\p{Script=Han}/u;

export function search(cat: Catalog, text: string, options: Options = {}): Found {
  const terms = readTerms(text);
  const found = run(cat, terms, options);
  if (found.ids.length || !terms.length) return found;
  // "迪爵火星塞" without a space: cut one word beside a Chinese character. A part number is never cut.
  for (let t = 0; t < terms.length; t++) {
    const word = terms[t].any[0];
    for (let i = 1; i < word.length; i++) {
      if (!HAN.test(word[i - 1]) && !HAN.test(word[i])) continue;
      const cut = run(cat, [...terms.slice(0, t), readTerm(word.slice(0, i)), readTerm(word.slice(i)), ...terms.slice(t + 1)], options);
      if (cut.ids.length) return cut;
    }
  }
  return found;
}

/** The rows of a part, those that match all the words first. */
export function listingsFor(cat: Catalog, part: number, terms: Term[]): { rows: Listing[]; matching: number } {
  const all = cat.listings(part);
  if (!terms.length) return { rows: all, matching: all.length };
  const text = cat.partText.texts[part];
  const rest = terms.filter((t) => !t.any.some((w) => text.includes(w)));
  const fits = (l: Listing) => inText(cat.placeText.texts[l.place.id], rest);
  const first = all.filter(fits);
  return { rows: first.length === all.length ? all : [...first, ...all.filter((l) => !fits(l))], matching: first.length };
}

/** Ids of the parts with exactly this number. For a barcode, or a typed number and Enter. */
export function withNumber(cat: Catalog, text: string): number[] {
  const number = fold(text);
  const ids: number[] = [];
  if (number) eachText(cat.partText, number, (id) => { if (cat.names[id][0] === number) ids.push(id); });
  return ids;
}

/** What to mark in the results: every word and the catalogue's words for it. */
export const marks = (terms: Term[]) => terms.flatMap((t) => t.any);
