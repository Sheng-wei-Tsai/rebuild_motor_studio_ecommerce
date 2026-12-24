// Reads 「二手車 勁戰 125 2019 23000公里 45000」. It only reports what is written.
// A number that could be two things is handed back as `unresolved`, not guessed.

import { redactSensitive } from "@/lib/journal/copywriter";
import type { VehicleFacts, VehicleKind } from "@/lib/vehicles/types";

export type ParsedVehicle = VehicleFacts & { unresolved: string[] };

const EMPTY: VehicleFacts = { name: "", brand: "", year: null, displacementCc: null, mileageKm: null, priceTwd: null, color: "", note: "" };

const DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };

/** 兩萬三千 -> 23000, 四萬五 -> 45000. Dictation writes numbers this way. */
function chineseNumber(text: string): number | null {
  const section = (part: string, scale: number): number | null => {
    let total = 0, digit: number | null = null, last = scale * 10;
    for (const ch of part) {
      if (ch in DIGIT) {
        digit = DIGIT[ch];
        if (digit === 0) last = 10; // 零 ends the 「四萬五」 shorthand
      } else if (ch in UNIT) {
        total += (digit ?? 1) * UNIT[ch];
        last = UNIT[ch];
        digit = null;
      } else return null;
    }
    return total + (digit ?? 0) * Math.max(1, last / 10);
  };
  const at = text.indexOf("萬");
  if (at < 0) return section(text, 0.1);
  const head = section(text.slice(0, at), 0.1);
  const tail = section(text.slice(at + 1), 1000);
  return head === null || tail === null ? null : head * 10000 + tail;
}

const CN = "[零〇一二兩三四五六七八九十百千萬]";

/** Full-width digits, thousands separators, 2.3萬 and 兩萬三千 all become plain digits. */
export function normalizeNumbers(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d+(?:\.\d+)?)\s*萬\s*(\d{1,4})?(千)?(?!\d)/g, (_, head: string, tail?: string, k?: string) => {
      const rest = !tail ? 0 : k ? Number(tail) * 1000 : tail.length === 1 ? Number(tail) * 1000 : Number(tail);
      return String(Math.round(Number(head) * 10000 + rest));
    })
    .replace(/(\d+(?:\.\d+)?)\s*千(?=\s*(?:公里|km|元|塊))/gi, (_, n: string) => String(Math.round(Number(n) * 1000)))
    .replace(/(\d+(?:\.\d+)?)\s*k(?=\s|$|元|塊|公里)/gi, (_, n: string) => String(Math.round(Number(n) * 1000)))
    // Spoken years come digit by digit: 二零一九年.
    .replace(/[零〇一二三四五六七八九]{4}(?=\s*年)/g, (m) => [...m].map((c) => DIGIT[c]).join(""))
    .replace(new RegExp(`${CN}{2,}(?=\\s*(?:公里|元|塊|cc))|(?<=(?:價格|售價|里程|賣)[是為:\\s]*)${CN}{2,}`, "gi"), (m) => String(chineseNumber(m) ?? m))
    .replace(new RegExp(`(?<![\\u4e00-\\u9fff])${CN}*萬${CN}*(?![\\u4e00-\\u9fff])`, "g"), (m) => String(chineseNumber(m) ?? m));
}

const COLORS = "消光黑|消光灰|消光藍|亮黑|珍珠白|銀灰|深灰|淺灰|鐵灰|灰藍|深藍|淺藍|水藍|粉紅|酒紅|米白|黑|白|紅|藍|灰|銀|綠|黃|橘|棕|金|紫|粉|米|卡其";
const COLOR = new RegExp(`^(?:${COLORS})(?:[/／、](?:${COLORS}))?色?$`);
const CC = new Set([50, 90, 100, 110, 115, 125, 135, 150, 155, 158, 160, 175, 180, 200, 250, 278, 300, 310, 321, 350, 390, 399, 400, 450, 500, 508, 530, 550, 560, 600, 650, 689, 700, 750, 765, 800, 850, 890, 900, 937, 950, 1000]);

/** Makes, and models only one maker in Taiwan sells. A lookup, not a guess: anything else stays blank. */
const BRANDS: [RegExp, string][] = [
  [/三陽|\bSYM\b|迪爵|\bJET\b|\bDRG|MMBCU|\bWOO\b|\bVIVO\b|活力|4MICA|\bFiddle\b|MAXSYM|CRUiSYM|\bGR\s?125/i, "三陽"],
  [/光陽|\bKYMCO\b|\bGP\s?125|\bMany\b|雷霆|\bVJR\b|\bRacing\b|\bKRV\b|\bRTS\b|大地名流/i, "光陽"],
  [/山葉|\bYAMAHA\b|勁戰|\bBWS\b|\bJOG\b|\bLimi\b|\bVinoora\b|\bRS\s?NEO\b|\bMT-?\d{2}|\bYZF|\bNMAX\b|\bXMAX\b|\bTMAX\b|\bFORCE\b|\bAugur\b/i, "山葉"],
  [/台鈴|\bSUZUKI\b|\bSUI\b|\bSaluto\b|\bGSX|\bADDRESS\b/i, "台鈴"],
  [/偉士牌|\bVESPA\b|\bGTS\s?\d{3}\b/i, "偉士牌"],
  [/本田|\bHONDA\b|\bCT\s?125\b|\bCB\d{3}|\bCBR/i, "本田"],
  [/宏佳騰|\bAEON\b/i, "宏佳騰"],
  [/川崎|\bKAWASAKI\b|\bNINJA\b/i, "川崎"],
  [/\bGOGORO\b/i, "Gogoro"],
];
export function brandOf(name: string): string {
  return BRANDS.find(([re]) => re.test(name))?.[1] ?? "";
}

/** Two or three letters and four digits, or the older way round. MT-07 and MT-125 are bikes. */
export const PLATE = /(?<![A-Z0-9])(?:[A-Z]{2,3}-\d{4}|\d{3,4}-[A-Z]{2,3})(?![A-Z0-9])/gi;

const thisYear = () => new Date().getFullYear();
const inRange = (n: number, low: number, high: number) => Number.isInteger(n) && n >= low && n <= high;
export const VALID = {
  year: (n: number) => inRange(n, 1930, thisYear() + 1),
  displacementCc: (n: number) => inRange(n, 20, 3000),
  mileageKm: (n: number) => inRange(n, 0, 999_999),
  priceTwd: (n: number) => inRange(n, 1000, 9_999_999),
};

export function vehicleKind(text: string): VehicleKind | null {
  const head = text.normalize("NFKC").trim();
  if (/^(二手車|中古車|二手|中古)(?=$|[\s:,，、。]|[^\s])/.test(head)) return "used";
  if (/^新車(?=$|[\s:,，、。]|[^\s])/.test(head) && !/^新車(款|展示|發表|上市|領牌|保養|定保|回廠)/.test(head)) return "new";
  return null;
}

/** 「勁戰 125 2019 23000公里 45000」 without saying what it is. Worth asking about, never acting on. */
export function looksLikeVehicle(text: string): boolean {
  const t = normalizeNumbers(text);
  const hints = [/\d+\s*(公里|km)\b/i, /(售|賣|出售|價格)/, /(?<!\d)(19|20)\d{2}(?!\d)/, /(?<!\d)\d{5,6}(?!\d)/].filter((re) => re.test(t)).length;
  return hints >= 2;
}

export function parseVehicle(input: string, kind: VehicleKind): ParsedVehicle {
  const facts: VehicleFacts = { ...EMPTY };
  const unresolved: string[] = [];
  // A plate or phone number typed along with the bike never gets this far into a name.
  let text = normalizeNumbers(input).replace(PLATE, " ").replace(/^\s*(二手車|中古車|二手|中古|新車)[\s:,，、]*/, "").trim();

  // 備註 takes the rest of its line.
  const notes: string[] = [];
  text = text.replace(/(?:備註|說明|車況)\s*[:：]?\s*([^\n]+)/g, (whole, note: string) => {
    notes.push(whole.startsWith("車況") ? `車況${note.startsWith(" ") ? "" : "："}${note.trim()}` : note.trim());
    return " ";
  });

  const take = (re: RegExp, keep: (n: number, raw: string) => boolean) => {
    text = text.replace(re, (whole, ...groups: string[]) => {
      const raw = groups.find((g) => typeof g === "string" && /^\d+$/.test(g));
      if (raw && keep(Number(raw), whole)) return " ";
      if (raw) unresolved.push(whole.trim());
      return " ";
    });
  };
  const first = <K extends "year" | "displacementCc" | "mileageKm" | "priceTwd">(key: K) => (n: number) => {
    if (!VALID[key](n) || facts[key] !== null) return false;
    facts[key] = n;
    return true;
  };
  take(/(?:里程|跑了?|已跑)\s*[:：]?\s*(\d+)\s*(?:公里|km)?/gi, first("mileageKm"));
  take(/(\d+)\s*(?:公里|km(?![a-z]))/gi, first("mileageKm"));
  take(/(?:價格|售價|賣|開價|NT\$?|\$)\s*[:：]?\s*(\d+)\s*(?:元|塊)?/gi, first("priceTwd"));
  take(/(\d+)\s*(?:元|塊)/g, first("priceTwd"));
  // 民國 108 年 is 2019; the preview shows the converted year.
  take(/(?:年份|出廠|西元)\s*[:：]?\s*(\d{4})\s*年?/g, first("year"));
  take(/(?<!\d)(\d{4})\s*年(?:份|式|出廠)?/g, first("year"));
  take(/(?:民國\s*)?(?<!\d)(\d{2,3})\s*年(?:份|式|出廠)?/g, (n) => first("year")(n + 1911));
  take(/(?:排氣量)\s*[:：]?\s*(\d+)\s*(?:cc)?/gi, first("displacementCc"));

  const colorWord = /(?:顏色|車色)\s*[:：]?\s*(\S+)/.exec(text);
  if (colorWord) {
    facts.color = colorWord[1].slice(0, 40);
    text = text.replace(colorWord[0], " ");
  }

  const name: string[] = [];
  const loose: number[] = [];
  for (const token of text.split(/[\s,，、。;；]+/).filter(Boolean)) {
    const cc = /^(\d{2,4})\s*cc$/i.exec(token);
    if (cc && facts.displacementCc === null && VALID.displacementCc(Number(cc[1]))) {
      facts.displacementCc = Number(cc[1]);
    } else if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (token.length === 4 && facts.year === null && VALID.year(n) && n >= 1950) facts.year = n;
      else if (CC.has(n) && name.length) {
        if (facts.displacementCc === null) facts.displacementCc = n;
        name.push(token); // 「勁戰 125」 is how the bike is known
      } else if (n >= 1000) loose.push(n);
      else if (name.length) name.push(token); // 「SMAX 2」
      else unresolved.push(token);
    } else if (!facts.color && COLOR.test(token)) facts.color = token;
    else name.push(token);
  }

  // A bare large number is the price only when it cannot be the mileage.
  if (loose.length === 1 && facts.priceTwd === null && (kind === "new" || facts.mileageKm !== null) && VALID.priceTwd(loose[0])) facts.priceTwd = loose[0];
  else unresolved.push(...loose.map(String));

  facts.name = name.join(" ").slice(0, 60);
  // Digits inside a name are not a displacement: a GTS300 is 278 cc.
  facts.brand = brandOf(facts.name);
  facts.note = redactSensitive(notes.join("\n")).slice(0, 600);
  return { ...facts, unresolved: [...new Set(unresolved)] };
}

type Correction = Partial<VehicleFacts>;
const CLEAR = /^(無|沒有|不寫|不公開|清空|請洽門市|洽門市|再議|未定|-)$/;

/**
 * 「價格 42000」「里程 21000」「年份 2018」, one per line or separated by commas.
 * null when the text is not a correction, so it can be treated as something else.
 */
export function parseCorrection(input: string): { patch: Correction; problems: string[] } | null {
  const lines = normalizeNumbers(input).split(/[\n;；]|[,，、](?=\s*(?:價格|售價|里程|年份|排氣量|顏色|車色|車名|車款|備註|品牌))/).map((l) => l.trim()).filter(Boolean);
  const patch: Correction = {};
  const problems: string[] = [];
  for (const line of lines) {
    const m = /^(?:改)?(價格|售價|里程|年份|排氣量|顏色|車色|車名|車款|備註|品牌)\s*(?:改成|改為|是|為|:|：)?\s*(.+)$/.exec(line);
    if (!m) return null;
    const value = m[2].trim();
    const clear = CLEAR.test(value);
    const number = Number(/^(?:NT\$?|\$)?\s*(\d+)\s*(?:元|塊|公里|km|年|cc)?$/i.exec(value)?.[1] ?? NaN);
    const set = (key: "priceTwd" | "mileageKm" | "year" | "displacementCc", n = number) => {
      if (clear) patch[key] = null;
      else if (VALID[key](n)) patch[key] = n;
      else problems.push(line);
    };
    if (m[1] === "價格" || m[1] === "售價") set("priceTwd");
    else if (m[1] === "里程") set("mileageKm");
    else if (m[1] === "年份") set("year", number < 200 ? number + 1911 : number);
    else if (m[1] === "排氣量") set("displacementCc");
    else if (m[1] === "顏色" || m[1] === "車色") patch.color = clear ? "" : value.slice(0, 40);
    else if (m[1] === "備註") patch.note = clear ? "" : redactSensitive(value).slice(0, 600);
    else if (m[1] === "品牌") patch.brand = clear ? "" : value.slice(0, 40);
    else if (!clear) {
      patch.name = value.slice(0, 60);
      patch.brand = brandOf(patch.name);
    }
  }
  return lines.length ? { patch, problems } : null;
}
