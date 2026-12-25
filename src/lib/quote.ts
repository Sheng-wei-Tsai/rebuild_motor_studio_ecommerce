// Rules for the on-the-spot quote at /admin/quote. Shared by the page, its API and the tests.
//
//  * Part numbers come from the manufacturers' rows of data/hfd-parts.csv only.
//  * The shop types every price. Nothing here suggests, remembers or stores one.
//  * A missing price is 待確認. It is never counted as 0.

import { taipeiDay } from "@/lib/booking";
import { cleanText, findBike } from "@/lib/check/options";
import { shopInfo } from "@/lib/data";

export const QUOTE_LIMITS = { parts: 40, labour: 10, qty: 99, price: 999_999, name: 30, days: 60 };

export const BRANDS = { SYM: "三陽", KYMCO: "光陽", YAMAHA: "山葉", SUZUKI: "台鈴" } as const;
export type QuoteBrand = keyof typeof BRANDS;

type Row = { brand: string; partNo: string; item: string; model: string; source: string; url: string };
export type QuoteBike = { brand: QuoteBrand; model: string; series: string; count: number };
/** One part number of one bike. `pages` is empty when the source is a web page, not a PDF. */
export type QuotePart = { partNo: string; item: string; source: string; url: string; pages: number[] };

export const partKey = (p: QuotePart) => `${p.partNo}|${p.item}`;

// ---- Finding the bike and its parts ----------------------------------------

export function listBikes(rows: Row[], seriesOf: Map<string, string>): QuoteBike[] {
  const parts = new Map<string, Set<string>>();
  for (const r of rows) {
    const key = `${r.brand}:${r.model}`;
    if (!parts.has(key)) parts.set(key, new Set());
    parts.get(key)!.add(`${r.partNo}|${r.item}`);
  }
  return [...parts].map(([key, found]) => {
    const cut = key.indexOf(":");
    return { brand: key.slice(0, cut) as QuoteBrand, model: key.slice(cut + 1), series: seriesOf.get(key) ?? "", count: found.size };
  }).sort((a, b) => a.model.localeCompare(b.model, "zh-Hant", { numeric: true }));
}

export function listParts(rows: Row[], brand: string, model: string): QuotePart[] {
  const found = new Map<string, QuotePart>();
  for (const r of rows) {
    if (r.brand !== brand || r.model !== model) continue;
    const key = `${r.partNo}|${r.item}`;
    const part = found.get(key) ?? { partNo: r.partNo, item: r.item, source: r.source, url: r.url, pages: [] };
    const page = Number(/#page=(\d+)$/.exec(r.url)?.[1]);
    if (page && !part.pages.includes(page)) part.pages = [...part.pages, page].sort((a, b) => a - b);
    found.set(key, part);
  }
  const rank = (p: QuotePart) => (PART_GROUPS.findIndex((g) => g.pattern.test(p.item)) + 1) || 99;
  return [...found.values()].sort((a, b) => rank(a) - rank(b));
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
const SAME_WORD: [RegExp, RegExp][] = [
  [/^(煞車)?(來令片?|煞車皮)$/, /[剎煞]車[片塊]組/],
  ...PART_GROUPS.map((g): [RegExp, RegExp] => [new RegExp(`^${g.name}$`), g.pattern]),
];

const norm = (text: string) => text.normalize("NFKC").toUpperCase().replace(/煞/g, "剎").replace(/[\s\-()]/g, "");
const terms = (text: string) => text.normalize("NFKC").trim().split(/\s+/).filter(Boolean);

export function findParts(parts: QuotePart[], text: string): QuotePart[] {
  const wanted = terms(text);
  return parts.filter((p) => {
    const blob = norm(p.item + "|" + p.partNo);
    return wanted.every((t) => blob.includes(norm(t)) || SAME_WORD.some(([word, pattern]) => word.test(t) && pattern.test(p.item)));
  });
}

/** Yamaha's catalogues carry type codes, never a generation, so 六代 cannot narrow anything. */
export const GENERATION = /[一二三四五六七八1-8]\s*代/g;

export function findBikes(bikes: QuoteBike[], text: string, brand: QuoteBrand | null): QuoteBike[] {
  const pool = brand ? bikes.filter((b) => b.brand === brand) : bikes;
  const wanted = terms(text.normalize("NFKC").replace(GENERATION, " ")).map(norm);
  const found = pool.filter((b) => {
    const blob = norm([b.brand, BRANDS[b.brand], b.series, b.model].join("|"));
    return wanted.every((t) => blob.includes(t));
  });
  if (found.length) return found;
  // A street name such as CYGNUS that the catalogue does not print.
  const known = findBike(text);
  return known ? pool.filter((b) => b.brand === known.brand && ((known.series && b.series === known.series) || known.model?.test(b.model))) : [];
}

export const bikeName = ({ brand, model, series }: QuoteBike) =>
  [BRANDS[brand], norm(model).includes(norm(series)) ? "" : series, model].filter(Boolean).join(" ");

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
