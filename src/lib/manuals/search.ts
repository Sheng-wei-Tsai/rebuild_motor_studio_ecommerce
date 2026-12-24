import type { Brand, BrandId, FaultCode, JobId, Model } from "./types";

export const JOBS: { id: JobId; name: string; words: string[] }[] = [
  { id: "oil", name: "機油", words: ["引擎機油", "換機油", "機油", "engineoil", "oil"] },
  { id: "gear", name: "齒輪油", words: ["齒輪油", "gearoil"] },
  { id: "plug", name: "火星塞", words: ["火星塞", "點火", "sparkplug", "plug"] },
  { id: "tyre", name: "胎壓", words: ["胎壓", "輪胎", "打氣", "tyre", "tire"] },
  { id: "brake", name: "煞車", words: ["煞車油", "剎車油", "煞車", "剎車", "來令", "brake"] },
  { id: "belt", name: "皮帶", words: ["傳動皮帶", "驅動皮帶", "皮帶", "傳動", "滾珠", "普利", "cvt", "belt"] },
  { id: "coolant", name: "冷卻液", words: ["冷卻液", "冷卻水", "水箱精", "水箱", "coolant"] },
  { id: "valve", name: "汽門", words: ["汽門間隙", "氣門", "汽門", "valve"] },
  { id: "air", name: "空濾", words: ["空氣濾芯", "空氣濾清器", "空濾"] },
  { id: "battery", name: "電瓶", words: ["電瓶", "電池", "battery"] },
  { id: "chassis", name: "轉向", words: ["舵軸承", "轉向", "龍頭"] },
  { id: "diag", name: "電腦診斷", words: ["電腦診斷", "診斷", "故障碼", "故障燈", "電腦", "ecu", "obd", "ydt"] },
];
/** Longest first, so 齒輪油 is not read as something shorter. */
const WORDS = JOBS.flatMap((j) => j.words.map((w) => [w, j.id] as const)).sort((a, b) => b[0].length - a[0].length);

/** Lower case, full width to half width, without spaces, dashes and brackets. */
export const squash = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s\-_/・·'’()（）.&]+/g, "");

export type Query = { brand: BrandId | null; job: JobId | null; code: string | null; rest: string[] };

export function parseQuery(input: string, brands: Brand[]): Query {
  let s = ` ${input.normalize("NFKC").toLowerCase()} `;
  const take = (word: string) => {
    if (!s.includes(word)) return false;
    s = s.replace(word, " ");
    return true;
  };
  const code = /(?<![a-z0-9])[pcbu][0-9a-f]{4}(?![a-z0-9])/.exec(s)?.[0] ?? null;
  if (code) take(code);
  let brand: BrandId | null = null;
  for (const b of brands)
    for (const word of [...b.name.toLowerCase().split(" / "), b.nameCn.toLowerCase()]) if (!brand && take(word)) brand = b.id;
  const job = WORDS.find(([word]) => take(word))?.[1] ?? null;
  return { brand, job, code: code?.toUpperCase() ?? null, rest: s.split(/\s+/).map(squash).filter(Boolean) };
}

/** Every remaining word must be part of the model's name, nickname or type code. */
export function findModels(models: Model[], q: Pick<Query, "brand" | "rest">): Model[] {
  const rank = (m: Model) => {
    const name = squash(m.name);
    const all = [name, ...m.codes.map(squash), ...m.aliases.map(squash)];
    if (!q.rest.every((w) => all.some((a) => a.includes(w)))) return -1;
    const whole = q.rest.join("");
    return !whole ? 1 : name === whole || all.includes(whole) ? 4 : name.startsWith(whole) ? 3 : name.includes(whole) ? 2 : 1;
  };
  return models
    .filter((m) => !q.brand || m.brand === q.brand)
    .map((m) => [rank(m), m] as const)
    .filter(([r]) => r >= 0)
    .sort((a, b) => b[0] - a[0])
    .map(([, m]) => m);
}

export const findFaults = (faults: FaultCode[], code: string, model?: string) =>
  faults.filter((f) => f.code === code && (!model || model in f.at));

/** Map.groupBy, for the older phones in the workshop that do not have it. */
export function groupBy<T>(list: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of list) {
    const k = key(item);
    const group = out.get(k);
    if (group) group.push(item);
    else out.set(k, [item]);
  }
  return out;
}
