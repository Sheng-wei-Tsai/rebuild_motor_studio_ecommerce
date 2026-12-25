// Rules for the on-the-spot quote at /admin/quote. Shared by the page, its API and the tests.
//
//  * Part numbers come from the manufacturers' rows of data/hfd-parts.csv only.
//  * Searching them is in parts-search/; here is what a quote needs from it.
//  * The shop types every price. Nothing here suggests, remembers or stores one.
//  * A missing price is 待確認. It is never counted as 0.

import { taipeiDay } from "@/lib/booking";
import { cleanText, findBike } from "@/lib/check/options";
import { shopInfo } from "@/lib/data";
import { fold } from "@/lib/parts-search/fold";
import { BRANDS, inText, readTerms, type Brand, type Catalog } from "@/lib/parts-search/search";

export const QUOTE_LIMITS = { parts: 40, labour: 10, qty: 99, price: 999_999, name: 30, days: 60 };

export { BRANDS };
export type QuoteBrand = Brand;

/** `places` are its ids in the catalogue, `text` is what a search for a bike reads. */
export type QuoteBike = { brand: QuoteBrand; model: string; series: string; count: number; places: number[]; text: string };
/** One part number of one bike. `pages` is empty when the source is a web page, not a PDF. */
export type QuotePart = { partNo: string; item: string; source: string; url: string; pages: number[] };

export const partKey = (p: { partNo: string; item: string }) => `${p.partNo}|${p.item}`;
export const bikeKey = (b: { brand: string; model: string }) => `${b.brand}:${b.model}`;

// ---- Finding the bike and its parts ----------------------------------------

export function listBikes(cat: Catalog): QuoteBike[] {
  const bikes = new Map<string, QuoteBike>();
  for (const { id, brand, model, series } of cat.places) {
    const bike = bikes.get(bikeKey({ brand, model }));
    if (bike) bike.places.push(id);
    else bikes.set(bikeKey({ brand, model }), {
      brand: brand as QuoteBrand, model, series, count: 0, places: [id],
      text: [brand, BRANDS[brand as QuoteBrand], series, model].map(fold).join("\n"),
    });
  }
  for (const bike of bikes.values()) bike.count = new Set(bike.places.flatMap((p) => cat.partsOf[p])).size;
  return [...bikes.values()];
}

/** A part as this bike's factory pages list it, or null when they do not. */
export function partFor(cat: Catalog, id: number, bike: QuoteBike): QuotePart | null {
  const rows = cat.listings(id).filter((l) => bike.places.includes(l.place.id));
  if (!rows.length) return null;
  const pages = new Set(rows.map((l) => Number(/#page=(\d+)$/.exec(l.url)?.[1] ?? 0)).filter(Boolean));
  return { partNo: cat.parts[id].partNo, item: cat.parts[id].item, source: rows[0].place.source, url: rows[0].url, pages: [...pages].sort((a, b) => a - b) };
}

/** Everyday jobs first. The catalogues print 剎車 and 蓄電池; the shop says 煞車 and 電瓶. */
export const PART_GROUPS = [
  { name: "火星塞", pattern: /火星塞(?!蓋)/ },
  { name: "電瓶", pattern: /電瓶|蓄電池/ },
  { name: "皮帶", pattern: /皮帶/ },
  { name: "空濾", pattern: /空氣濾清/ },
  { name: "機油", pattern: /機油|專用油|MOTOR (ENGINE )?OIL/ },
  { name: "齒輪油", pattern: /齒輪油/ },
  { name: "煞車", pattern: /[剎煞]車/ },
  { name: "輪胎", pattern: /^輪胎/ },
  { name: "燈泡", pattern: /燈泡/ },
  { name: "保險絲", pattern: /保險絲/ },
];

/** For each part, the place of its group above. Parts in no group come last. */
export function groupRanks(cat: Catalog): number[] {
  const known = new Map<string, number>();
  return cat.parts.map(({ item }) => {
    let rank = known.get(item);
    if (rank === undefined) known.set(item, rank = (PART_GROUPS.findIndex((g) => g.pattern.test(item)) + 1) || 99);
    return rank;
  });
}

/** Yamaha's catalogues carry type codes, never a generation, so 六代 cannot narrow anything. */
export const GENERATION = /[一二三四五六七八1-8]\s*代/g;
export const withoutGeneration = (text: string) => text.normalize("NFKC").replace(GENERATION, " ");

/** Bikes whose brand, series or model holds every word. */
export function namedBikes(bikes: QuoteBike[], text: string, brand: QuoteBrand | null): QuoteBike[] {
  const wanted = readTerms(withoutGeneration(text));
  return bikes.filter((b) => (!brand || b.brand === brand) && inText(b.text, wanted));
}

export function findBikes(bikes: QuoteBike[], text: string, brand: QuoteBrand | null): QuoteBike[] {
  const found = namedBikes(bikes, text, brand);
  if (found.length) return found;
  // A street name that the catalogue does not print.
  const known = findBike(text);
  return known ? bikes.filter((b) => (!brand || b.brand === brand) && b.brand === known.brand && ((known.series && b.series === known.series) || known.model?.test(b.model))) : [];
}

export const bikeName = ({ brand, model, series }: { brand: string; model: string; series: string }) =>
  [BRANDS[brand as QuoteBrand], fold(model).includes(fold(series)) ? "" : series, model].filter(Boolean).join(" ");

// ---- Money -------------------------------------------------------------------

export type Amount = { value: number | null; error?: string };

/** Whole NT dollars as typed. Empty is "not known yet"; anything unclear is an error, never a guess. */
export function readPrice(raw: string): Amount {
  const text = raw.normalize("NFKC").replace(/[\s,]/g, "");
  if (!text) return { value: null };
  if (!/^\d+$/.test(text)) return { value: null, error: "請填整數元，不要小數或符號" };
  const value = Number(text);
  return value > QUOTE_LIMITS.price ? { value: null, error: `單價最多 ${money(QUOTE_LIMITS.price)} 元` } : { value };
}

export function readQty(raw: string): Amount {
  const text = raw.normalize("NFKC").trim();
  const value = Number(text);
  return /^\d+$/.test(text) && value >= 1 && value <= QUOTE_LIMITS.qty ? { value } : { value: null, error: `數量請填 1 到 ${QUOTE_LIMITS.qty}` };
}

export const money = (value: number) => value.toLocaleString("en-US");

export type PartLine = { part: QuotePart; qty: string; price: string };
export type LabourLine = { id: string; name: string; price: string };
export type Quote = { bike: QuoteBike | null; parts: PartLine[]; labour: LabourLine[]; validUntil: string };

const readPart = (line: PartLine) => {
  const qty = readQty(line.qty), price = readPrice(line.price);
  return { qty, price, total: qty.value !== null && price.value !== null ? qty.value * price.value : null };
};
export const partTotal = (line: PartLine) => readPart(line).total;
export const labourName = (line: LabourLine) => cleanText(line.name, QUOTE_LIMITS.name);
const labourError = (line: LabourLine) => (labourName(line) ? undefined : "請填工資項目");

/** `sum` holds the lines with a price only; `pending` counts the others. */
export function quoteTotal({ parts, labour }: Pick<Quote, "parts" | "labour">) {
  const amounts = [...parts.map(partTotal), ...labour.map((l) => readPrice(l.price).value)];
  const priced = amounts.filter((a) => a !== null);
  return { sum: priced.reduce((a, b) => a + b, 0), lines: amounts.length, pending: amounts.length - priced.length };
}

export function totalLabel(quote: Pick<Quote, "parts" | "labour">) {
  const { sum, lines, pending } = quoteTotal(quote);
  if (!pending) return `合計 ${money(sum)} 元`;
  return pending === lines ? "合計待確認" : `合計 ${money(sum)} 元（不完整，${pending} 項待確認）`;
}

// ---- Dates -------------------------------------------------------------------

export function addDays(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
export const today = (now = new Date()) => taipeiDay(now);
export function dayLabel(day: string) {
  return `${day.replaceAll("-", "/")}（${"日一二三四五六"[new Date(`${day}T00:00:00Z`).getUTCDay()]}）`;
}
export function validDay(day: string, now = new Date()) {
  const first = today(now);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && day >= first && day <= addDays(first, QUOTE_LIMITS.days);
}

// ---- The message ---------------------------------------------------------------

/** What still stops the message from being sent. A missing price does not: it is said in the text. */
export function quoteProblems(quote: Quote, now = new Date()): { at: string; message: string }[] {
  const { parts, labour } = quote;
  if (!parts.length && !labour.length) return [{ at: "empty", message: "還沒有項目。先勾零件或加工資。" }];
  const found: { at: string; message: string }[] = [];
  for (const line of parts) {
    const { qty, price } = readPart(line);
    for (const [field, error] of [["qty", qty.error], ["price", price.error]]) if (error) found.push({ at: `${field}:${partKey(line.part)}`, message: `${line.part.item}：${error}` });
  }
  labour.forEach((line, i) => {
    const name = labourError(line), price = readPrice(line.price).error;
    if (name) found.push({ at: `name:${line.id}`, message: `第 ${i + 1} 筆工資：${name}` });
    if (price) found.push({ at: `price:${line.id}`, message: `${labourName(line) || "工資"}：${price}` });
  });
  if (parts.length > QUOTE_LIMITS.parts) found.push({ at: "empty", message: `零件最多 ${QUOTE_LIMITS.parts} 項` });
  if (labour.length > QUOTE_LIMITS.labour) found.push({ at: "empty", message: `工資最多 ${QUOTE_LIMITS.labour} 筆` });
  if (!validDay(quote.validUntil, now)) found.push({ at: "valid", message: "請選有效日" });
  return found;
}

export const sourceLine = (p: QuotePart) => (p.pages.length ? `${p.source}，第 ${p.pages.join("、")} 頁` : `${p.source}官網`);

export function quoteText(quote: Quote, now = new Date()): string {
  const { bike, parts, labour, validUntil } = quote;
  const out = [
    `${shopInfo.nameCn} 估價`,
    `車款：${bike ? bikeName(bike) : "目錄未收錄，請以車身號碼核對"}`,
    `估價日：${dayLabel(today(now))}`,
  ];
  if (parts.length) {
    out.push("", "零件");
    parts.forEach((line, i) => {
      const { qty, price, total } = readPart(line);
      out.push(`${i + 1}. ${line.part.item}`, `　料號 ${line.part.partNo}`);
      out.push(total === null ? `　數量 ${qty.value ?? "待確認"}，單價待確認` : `　數量 ${qty.value} × ${money(price.value!)} = ${money(total)} 元`);
      out.push(`　來源：${sourceLine(line.part)}`);
    });
  }
  if (labour.length) {
    out.push("", "工資");
    labour.forEach((line, i) => {
      const { value } = readPrice(line.price);
      out.push(`${i + 1}. ${labourName(line) || "（未填項目）"}：${value === null ? "待確認" : `${money(value)} 元`}`);
    });
  }
  out.push("", totalLabel(quote));
  if (quoteTotal(quote).pending) out.push("待確認的項目沒有算進合計。");
  out.push(`有效日：${validDay(validUntil, now) ? `到 ${dayLabel(validUntil)}` : "未選"}`, "追加項目先經同意。");
  if (parts.length) {
    out.push("料號依原廠公開資料，安裝前以車身號碼核對。", "", "原廠資料");
    out.push(...new Set(parts.map((l) => l.part.url.split("#")[0])));
  }
  out.push("", `${shopInfo.nameCn} ${shopInfo.phone}`);
  return out.join("\n");
}
