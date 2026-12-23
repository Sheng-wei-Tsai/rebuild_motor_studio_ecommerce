// Taiwan manufacturer consumables for the bike a rider typed.
// Every part number comes from data/hfd-parts.csv; nothing is typed in here.

import { groupParts, readCatalog, type CsvPart, type PartCategory, type PartRow } from "@/lib/guides";
import { findBike, type Drive } from "./options";

export { OFFICIAL_SOURCES } from "@/lib/guides";

const CATEGORIES: PartCategory[] = [
  { name: "火星塞", pattern: /火星塞(?!蓋)/ },
  { name: "電瓶", pattern: /電瓶|^蓄電池總成$/ },
  { name: "傳動皮帶", pattern: /皮帶/ },
  { name: "空氣濾清器", pattern: /^空氣濾清(網|器單元)$/ },
  { name: "齒輪油", pattern: /齒輪油/ },
  { name: "機油", pattern: /機油|專用油|MOTOR (ENGINE )?OIL/ },
  { name: "煞車來令片", pattern: /^前?剎車[片塊]組/ },
];

export type CatalogResult = {
  specs: { category: string; rows: PartRow[] }[];
  /** Consumables the official documents do not give us for this bike. */
  missing: string[];
  /** Scope of the data, or why there is none. */
  note: string;
  drive: Drive;
  guideSlug?: string;
};

const compact = (text: string) => text.toUpperCase().replace(/[^A-Z0-9\u4e00-\u9fff]/g, "");
// Words shared by many bikes; alone they identify nothing.
const GENERIC = new Set(["SYM", "KYMCO", "YAMAHA", "SUZUKI", "ABS", "CBS", "LED", "MOTO", "KEYLESS", "BREMBO"]);

/** Bikes outside the known list: match the catalog's own model names. */
function matchByName(parts: CsvPart[], bike: string): CsvPart[] {
  const words = bike.toUpperCase().split(/[^A-Z0-9\u4e00-\u9fff]+/).filter((w) => w && !GENERIC.has(w));
  const whole = compact(words.join(""));
  if (/^\d*$/.test(whole)) return [];
  if (whole.length >= 3 || /^[\u4e00-\u9fff]{2,}$/.test(whole)) {
    const found = parts.filter((p) => compact(p.model).includes(whole));
    if (found.length) return found;
  }
  const names = words.filter((w) => w.length >= 3 && !/^\d+$/.test(w));
  return parts.filter((p) => p.model.toUpperCase().split(/[\s()]+/).some((w) => names.includes(w)));
}

/** "Many 110" or "勁戰 B8R9": keep matching models when there are any. */
function narrow(parts: CsvPart[], bike: string): CsvPart[] {
  let kept = parts;
  for (const token of bike.toUpperCase().match(/[A-Z]*\d[A-Z0-9]+/g) ?? []) {
    const found = kept.filter((p) => compact(p.model).includes(token));
    if (found.length) kept = found;
  }
  return kept;
}

export async function lookupCatalog(bikeModel: string): Promise<CatalogResult> {
  const known = findBike(bikeModel);
  const drive = known?.drive ?? "other";
  const base = { drive, ...(known?.guideSlug ? { guideSlug: known.guideSlug } : {}) };
  if (known?.brand === "VESPA")
    return {
      ...base,
      specs: [],
      missing: [],
      note: "目前沒有可公開核對的偉士牌台灣官方料號，所以不列出。老偉士請依車身號碼到店核對，也可以先看我們的老偉士牌專修指南。",
    };

  const { parts, seriesOf } = await readCatalog();
  const selected = known
    ? parts.filter(
        (p) =>
          p.brand === known.brand &&
          ((known.series && seriesOf.get(`${p.brand}:${p.model}`) === known.series) || known.model?.test(p.model)),
      )
    : matchByName(parts, bikeModel);
  const rows = groupParts(narrow(selected, bikeModel), CATEGORIES);
  const specs = CATEGORIES.map(({ name }) => ({ category: name, rows: rows.filter((r) => r.category === name) })).filter(
    (g) => g.rows.length > 0,
  );
  if (!specs.length) {
    const electric = /gogoro|e-?woo|e-?moving|ionex|電動/i.test(bikeModel);
    return {
      ...base,
      specs,
      missing: [],
      note:
        "目前沒有這個車款可公開核對的台灣官方料號，所以不列出。請到店依車身型式核對。" +
        (electric ? "電動機車的檢查項目與燃油車不同，下方內容以燃油車為主，請先來電確認。" : ""),
    };
  }
  const generation = bikeModel.match(/[一二三四五六七1-7]\s*代/)?.[0];
  return {
    ...base,
    specs,
    missing: CATEGORIES.map((c) => c.name).filter((name) => !specs.some((g) => g.category === name)),
    note:
      known?.series === "勁戰"
        ? `山葉零件手冊以型式代碼區分，沒有標示${generation ? `「${generation}」` : "第幾代"}，所以列出勁戰系列各型式，不以代數推定。五期等部分年式的手冊未公開，不在表內。請用行照或車身型式核對。`
        : "同名車有不同型式與年份，規格可能不同。請用行照或車身型式，對照「適用型式」後再訂料。",
  };
}
