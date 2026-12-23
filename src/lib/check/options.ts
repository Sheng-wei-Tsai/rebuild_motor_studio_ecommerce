// Choices and helpers shared by the /check page, its API and /booking.
// No filesystem access here: this file is bundled for the browser.

import { redactPersonal } from "./redact";

export const DISCLAIMER = "實際狀況與報價依現場拆檢為準";

export const LIMITS = { bike: 40, note: 200, mileageKm: 999_999, bookingNote: 160 };

export const SYMPTOMS = [
  "冷車難發／發不動",
  "起步抖動／加速無力",
  "煞車異音／手感偏軟",
  "引擎異音／震動變大",
  "電瓶沒電／燈光變暗",
  "剛到里程要做定期保養",
  "排氣定檢前檢查",
] as const;
export type Symptom = (typeof SYMPTOMS)[number];

export const MILEAGE_PRESETS = [1000, 5000, 10000, 20000];

export const POPULAR_BIKES = ["六代勁戰", "勁戰", "迪爵", "全新迪爵", "JET SL", "GP125", "Many 110", "雷霆 S 125", "SUI", "偉士牌"];

export const MORE_BIKES = [
  "一代勁戰", "二代勁戰", "三代勁戰", "四代勁戰", "五代勁戰", "七代勁戰", "勁戰 NXC125", "勁戰 GQR125",
  "JET SR", "活力 125", "Many 125", "雷霆 S 150", "Saluto", "Swish", "Address 110", "Address V125G", "JOG 125",
];

/** cvt: scooter belt drive. classic: hand-shift Vespa. other: not known. */
export type Drive = "cvt" | "classic" | "other";

export type KnownBike = {
  brand: "YAMAHA" | "SYM" | "KYMCO" | "SUZUKI" | "VESPA";
  /** What the rider may type. */
  alias: RegExp;
  /** Which catalog rows belong to it: hfd-series.csv series and/or model name. */
  series?: string;
  model?: RegExp;
  drive: Drive;
  guideSlug?: string;
};

// Most specific first, so 全新迪爵 wins over 迪爵.
const KNOWN_BIKES: KnownBike[] = [
  { brand: "VESPA", alias: /偉士|vespa/i, drive: "classic", guideSlug: "vespa-classic-repair-taipei" },
  { brand: "YAMAHA", alias: /勁戰|cygnus|NXC\s?125|GQR\s?125/i, series: "勁戰", drive: "cvt", guideSlug: "cygnus-maintenance-tianmu" },
  { brand: "YAMAHA", alias: /(?<![A-Za-z])JOG(?![A-Za-z])|LSA\s?125/i, series: "Jog", drive: "cvt" },
  { brand: "SYM", alias: /全新迪爵/, model: /^全新迪爵/, drive: "cvt", guideSlug: "duke-jetsl-commuter-care" },
  { brand: "SYM", alias: /迪爵/, model: /^迪爵/, drive: "cvt", guideSlug: "duke-jetsl-commuter-care" },
  { brand: "SYM", alias: /JET\s*SL/i, model: /^JET SL/, drive: "cvt", guideSlug: "duke-jetsl-commuter-care" },
  { brand: "SYM", alias: /JET\s*SR/i, model: /^JET SR/, drive: "cvt" },
  { brand: "SYM", alias: /活力/, series: "活力", drive: "cvt" },
  { brand: "KYMCO", alias: /(?<![A-Za-z])GP\s?-?125/i, series: "GP", drive: "cvt", guideSlug: "kymco-gp-many-care" },
  { brand: "KYMCO", alias: /(?<![A-Za-z])i?Many(?![A-Za-z])/i, series: "Many", drive: "cvt", guideSlug: "kymco-gp-many-care" },
  { brand: "KYMCO", alias: /雷霆|(?<![A-Za-z])racing(?![A-Za-z])/i, series: "雷霆", model: /^RACING (S |King )?\d/i, drive: "cvt" },
  { brand: "SUZUKI", alias: /(?<![A-Za-z])SUI(?![A-Za-z])/i, model: /^SUI$/, drive: "cvt", guideSlug: "suzuki-sui-saluto-care" },
  { brand: "SUZUKI", alias: /saluto/i, model: /^SALUTO$/, drive: "cvt", guideSlug: "suzuki-sui-saluto-care" },
  { brand: "SUZUKI", alias: /swish/i, model: /^SWISH$/, drive: "cvt" },
  { brand: "SUZUKI", alias: /address/i, model: /^ADDRESS /, drive: "cvt" },
];

export const findBike = (text: string) => KNOWN_BIKES.find((b) => b.alias.test(text));

/** One line, no control characters, plates and phone numbers replaced. */
export function cleanText(text: string, max: number): string {
  const line = text.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim();
  return redactPersonal(line).slice(0, max).trim();
}

/** A bike name needs no "hidden" markers; what was hidden is simply dropped. */
export const cleanBike = (text: string) =>
  cleanText(text, LIMITS.bike * 2).replace(/［[^］]*(?:］|$)/g, " ").replace(/\s+/g, " ").trim().slice(0, LIMITS.bike).trim();

type QueryValue = string | string[] | undefined;
const first = (value: QueryValue) => (Array.isArray(value) ? value[0] : value) ?? "";

/** Untrusted /booking query values, made safe to show in the form. */
export function bookingPrefill(query: { bike?: QueryValue; note?: QueryValue }) {
  const bike = cleanBike(first(query.bike));
  return { bike, note: cleanText(first(query.note), LIMITS.bookingNote), brandId: findBike(bike)?.brand.toLowerCase() ?? "" };
}
