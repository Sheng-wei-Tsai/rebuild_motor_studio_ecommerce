import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readCatalog } from "@/lib/guides";
import { fold, highlight, SAME } from "@/lib/parts-search/fold";
import { buildGrams, eachText } from "@/lib/parts-search/grams";
import { countPart, countWord, HALF_LIFE_DAYS, KEEP, looksPersonal, noHabits, orderBy, readHabits, shopUse, togglePin, topUses, worth } from "@/lib/parts-search/habits";
import { packRows, type Pack } from "@/lib/parts-search/pack";
import { BRANDS, inText, listingsFor, openCatalog, readTerms, search, withNumber, type Brand } from "@/lib/parts-search/search";
import { SHOP_WORDS } from "@/lib/parts-search/words";

const { parts: rows, seriesOf } = await readCatalog();
const text = readFileSync("data/hfd-parts-index.json", "utf8");
const pack = JSON.parse(text) as Pack;
const cat = openCatalog(pack);
const numbers = (q: string, options = {}) => search(cat, q, options).ids.map((id) => cat.parts[id].partNo);

const plain = rows.map((r) => ({
  key: `${r.brand}|${r.partNo}|${r.item}`,
  bikeKey: `${r.brand}|${r.model}`,
  part: [r.partNo, r.item].map(fold).join("\n"),
  all: [r.partNo, r.item, r.brand, BRANDS[r.brand as Brand], seriesOf.get(`${r.brand}:${r.model}`) ?? "", r.model, r.source].map(fold).join("\n"),
}));

/** The same answer the slow way: read every row for every word. */
function scan(q: string, places?: Set<string>) {
  const terms = readTerms(q);
  const found = new Set<string>();
  for (const r of plain) {
    if (found.has(r.key) || (places && !places.has(r.bikeKey))) continue;
    if (inText(places ? r.part : r.all, terms)) found.add(r.key);
  }
  return [...found].sort();
}
const keys = (ids: number[]) => ids.map((id) => `${cat.parts[id].brand}|${cat.parts[id].partNo}|${cat.parts[id].item}`).sort();

let seed = 20261225;
const random = (n: number) => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return Math.floor((seed / 0x80000000) * n);
};
const cut = (s: string, longest: number) => {
  const at = random(s.length);
  return s.slice(at, at + 1 + random(longest));
};

describe("the index file", () => {
  it("is what the script makes from the CSV today: run `npm run parts:index`", () => {
    expect(text === JSON.stringify(packRows(rows, seriesOf)) + "\n").toBe(true);
  });

  it("holds every row of the CSV and nothing else", () => {
    const back = cat.parts.flatMap((p) => cat.listings(p.id).map((l) => [p.brand, p.partNo, p.item, l.place.model, l.place.source, l.url].join(",")));
    expect(back.sort()).toEqual(rows.map((r) => [r.brand, r.partNo, r.item, r.model, r.source, r.url].join(",")).sort());
    for (const p of cat.places) expect(p.series).toBe(seriesOf.get(`${p.brand}:${p.model}`) ?? "");
  });
});

describe("one spelling", () => {
  it("ignores width, case, spaces, dashes, brackets and how a character is written", () => {
    expect(fold("ｇｐ－125 (A)")).toBe("GP125A");
    expect(fold("4c6–e7641 00")).toBe("4C6E764100");
    expect(fold("煞車")).toBe(fold("剎車"));
    expect(fold("刹车")).toBe(fold("煞車"));
    expect(fold("臺灣")).toBe(fold("台湾"));
    expect(fold("电瓶")).toBe(fold("電瓶"));
  });

  it("only merges into characters the catalogue prints", () => {
    const printed = new Set(rows.map((r) => r.item + r.model + r.source).join("") + [...seriesOf.values()].join("") + Object.values(BRANDS).join(""));
    for (const [other, keep] of SAME) {
      expect(printed.has(keep), `${other} to ${keep}`).toBe(true);
      expect(SAME.has(keep), keep).toBe(false);
    }
  });

  it("marks the printed text, whatever was typed", () => {
    const show = (t: string, ...w: string[]) => highlight(t, w.map(fold)).map((p) => (p.hit ? `[${p.text}]` : p.text)).join("");
    expect(show("4C6-E7641-00", "6e76")).toBe("4C[6-E76]41-00");
    expect(show("前剎車片組", "煞車", "片")).toBe("前[剎車片]組");
    expect(show("火星塞（手冊型號）", "塞手冊")).toBe("火星[塞（手冊]型號）");
    expect(show("火星塞", "電瓶")).toBe("火星塞");
    for (let i = 0; i < 300; i++) {
      const { item } = rows[random(rows.length)];
      expect(highlight(item, [fold(cut(item, 3)), fold(cut(item, 2))]).map((p) => p.text).join("")).toBe(item);
    }
  });
});

describe("the gram index", () => {
  it("agrees with reading every text", () => {
    const texts = Array.from({ length: 400 }, () => Array.from({ length: random(12) }, () => "AB1火星塞\n"[random(8)]).join(""));
    const grams = buildGrams(texts);
    for (let i = 0; i < 2000; i++) {
      const word = Array.from({ length: 1 + random(5) }, () => "AB1火星塞"[random(6)]).join("");
      const found: number[] = [];
      eachText(grams, word, (id) => found.push(id));
      expect(found, word).toEqual(texts.flatMap((t, id) => (t.includes(word) ? [id] : [])));
    }
  });
});

describe("searching", () => {
  it("gives the same parts as a slow scan of every row, for 3,000 random searches", () => {
    let some = 0;
    for (let i = 0; i < 3000; i++) {
      const r = rows[random(rows.length)], other = rows[random(rows.length)];
      const from = [r.partNo, r.item, r.model, seriesOf.get(`${r.brand}:${r.model}`) ?? "", BRANDS[r.brand as Brand], random(4) ? r.partNo : other.item].filter(Boolean);
      const q = Array.from({ length: 1 + random(3) }, () => cut(from[random(from.length)], 6)).join(" ");
      const expected = scan(q);
      if (!expected.length) continue; // then a word may be cut in two, tested below
      some++;
      expect(keys(search(cat, q).ids), q).toEqual(expected);
    }
    expect(some).toBeGreaterThan(1500);
  }, 60_000);

  it("does the same within one bike", () => {
    for (let i = 0; i < 800; i++) {
      const r = rows[random(rows.length)];
      const places = cat.places.filter((p) => p.brand === r.brand && p.model === r.model).map((p) => p.id);
      const q = Array.from({ length: 1 + random(2) }, () => cut(random(2) ? r.item : r.partNo, 5)).join(" ");
      expect(keys(search(cat, q, { places }).ids), q).toEqual(scan(q, new Set([`${r.brand}|${r.model}`])));
    }
  }, 60_000);

  it("puts a whole number or name first, then a beginning, then a piece", () => {
    const place = (q: string) => search(cat, q).ids.map((id) => {
      const words = [cat.parts[id].partNo, cat.parts[id].item.replace(/（.*/, ""), cat.parts[id].item].map(fold);
      return words.includes(fold(q)) ? 0 : words.some((w) => w.startsWith(fold(q))) ? 1 : 2;
    });
    for (const q of ["火星塞", "滾珠", "LR7D", "4C6", "皮帶"]) expect(place(q), q).toEqual([...place(q)].sort());
    expect(search(cat, "lr7d").exact).toBeGreaterThan(0);
    expect(cat.parts[search(cat, "火星塞").ids[0]].item).toMatch(/^火星塞(（|$)/);
  });

  it("then puts what the shop uses first", () => {
    const [first, , third] = search(cat, "皮帶").ids;
    const order = orderBy(cat.parts, new Map([[cat.parts[third].key, 1]]));
    expect(search(cat, "皮帶", { order }).ids.slice(0, 2)).toEqual([third, first]);
    expect(keys(search(cat, "皮帶", { order }).ids)).toEqual(keys(search(cat, "皮帶").ids));
  });

  it("only joins words of one row: a part is never shown for a bike it is not listed for", () => {
    const found = search(cat, "迪爵 火星塞");
    expect(found.ids.length).toBeGreaterThan(0);
    for (const id of found.ids) {
      const { rows: all, matching } = listingsFor(cat, id, found.terms);
      expect(matching).toBeGreaterThan(0);
      for (const l of all.slice(0, matching)) expect(l.place.series + l.place.model).toContain("迪爵");
      expect(all.length).toBe(cat.listings(id).length);
    }
    // Two bikes of one part do not add up to a match.
    const two = cat.parts.find((p) => {
      const models = cat.listings(p.id).map((l) => l.place.model);
      return models.includes("NXC125N 1MS1") && models.includes("NXC125LA 4C64");
    })!;
    expect(numbers(`${two.partNo} 1MS1`)).toContain(two.partNo);
    expect(numbers(`${two.partNo} 1MS1 4C64`)).toEqual([]);
  });

  it("reads a bike and a part typed without a space, but never cuts a part number", () => {
    expect(keys(search(cat, "迪爵火星塞").ids)).toEqual(keys(search(cat, "迪爵 火星塞").ids));
    expect(numbers("GP125火星塞")).toEqual(numbers("GP125 火星塞"));
    expect(numbers("LR7DX")).toEqual([]);
    expect(numbers("4C6E7641009")).toEqual([]);
  });

  it("does not list every part of a bike when only the bike was typed, if asked not to", () => {
    expect(numbers("活力", { partWord: true })).toEqual([]);
    expect(numbers("活力 火星塞", { partWord: true })).toEqual(["LR7D"]);
    expect(numbers("活力").length).toBeGreaterThan(1);
  });

  it("ignores half-typed bopomofo", () => {
    expect(numbers("火星塞ㄉㄧㄢˋ")).toEqual(numbers("火星塞"));
    expect(readTerms("ㄏㄨㄛˇ")).toEqual([]);
  });

  it("finds a scanned number with or without its dashes", () => {
    for (const code of ["4C6-E7641-00", "4c6e764100", " 4C6 E7641 00 "]) expect(withNumber(cat, code).map((id) => cat.parts[id].partNo), code).toEqual(["4C6-E7641-00"]);
    expect(withNumber(cat, "E7641")).toEqual([]);
    expect(withNumber(cat, "")).toEqual([]);
  });

  it("also searches the shop's old numbers, which have no bike", () => {
    const both = openCatalog(pack, [{ brand: "SYM", partNo: "OLD-TEST-01", item: "測試副廠皮帶", words: "舊料號" }]);
    const found = (q: string) => search(both, q).ids.map((id) => both.parts[id].partNo);
    for (const q of ["oldtest", "OLD-TEST-01", "三陽 副廠", "SYM 舊料號"]) expect(found(q), q).toEqual(["OLD-TEST-01"]);
    expect(both.listings(both.parts.length - 1)).toEqual([]);
    expect(found("活力 副廠")).toEqual([]);
  });
});

describe("shop words", () => {
  it("point to text the catalogue prints", () => {
    const printed = [...new Set(rows.map((r) => r.item)), ...seriesOf.values()].map(fold);
    for (const { print, say, why } of SHOP_WORDS) {
      expect(why).not.toBe("");
      for (const p of print) expect(printed.some((t) => t.includes(fold(p))), `${say[0]}: ${p}`).toBe(true);
    }
    const said = SHOP_WORDS.flatMap((w) => w.say.map(fold));
    expect(new Set(said).size).toBe(said.length);
  });

  it("find the catalogue's word, and say so", () => {
    expect(numbers("普拉古")).toEqual(numbers("火星塞"));
    expect(readTerms("來令片")[0].also).toEqual(["剎車片組", "剎車塊組"]);
    for (const id of search(cat, "來令片").ids) expect(cat.parts[id].item).toMatch(/剎車[片塊]組/);
    for (const id of search(cat, "汽門").ids) expect(cat.parts[id].item).not.toContain("氣門嘴");
  });
});

describe("common words and parts", () => {
  const NOW = Date.UTC(2026, 11, 25), DAY = 86_400_000;
  it("fade, so recent use counts more", () => {
    let h = noHabits();
    for (let i = 0; i < 3; i++) h = countPart(h, "SYM:OLD", NOW);
    const later = NOW + HALF_LIFE_DAYS * 2 * DAY;
    expect(worth(h.parts["SYM:OLD"], later)).toBeCloseTo(0.75, 1);
    h = countPart(h, "SYM:NEW", later);
    expect(topUses(h.parts)).toEqual(["SYM:NEW", "SYM:OLD"]);
  });

  it("stay within their limits and still learn new ones", () => {
    let h = noHabits();
    for (let i = 0; i < KEEP.words + 30; i++) h = countWord(countWord(h, `字${"甲乙丙丁戊己庚辛壬癸"[i % 10]}${String.fromCharCode(0x4e00 + i)}`, NOW), `字${"甲乙丙丁戊己庚辛壬癸"[i % 10]}${String.fromCharCode(0x4e00 + i)}`, NOW);
    expect(Object.keys(h.words)).toHaveLength(KEEP.words);
    h = countWord(h, "皮帶", NOW);
    expect(Object.keys(h.words)).toHaveLength(KEEP.words);
    expect(h.words).toHaveProperty("皮帶");
    for (let i = 0; i < KEEP.pins + 5; i++) h = togglePin(h, `SYM:${i}`);
    expect(h.pins).toHaveLength(KEEP.pins);
  });

  it("never keep a phone number, a plate or an address", () => {
    for (const q of ["0912345678", "0912-345-678", "０９１２ ３４５ ６７８", "02 2345 6789", "2345 6789", "ABC-1234", "abc1234", "火星塞 ABC-1234", "123-ABC", "MKB 5678", "someone@example.com", "A123456789"]) {
      expect(looksPersonal(q), q).toBe(true);
      expect(countWord(noHabits(), q, NOW), q).toEqual(noHabits());
    }
    for (const q of ["火星塞", "GP125", "NXC125", "LR7D", "迪爵 皮帶", "4C6 E7641"]) expect(looksPersonal(q), q).toBe(false);
  });

  it("count one word once, however it is written", () => {
    expect(Object.keys(countWord(countWord(noHabits(), "gp125", NOW), "GP 125", NOW).words)).toEqual(["GP 125"]);
  });

  it("take counts from an imported history without keeping them", () => {
    const h = togglePin(countPart(noHabits(), "SYM:A", NOW), "SYM:P");
    const use = shopUse(h, NOW, { "SYM:B": 40, "SYM:A": 1 });
    expect([...use].sort((a, b) => b[1] - a[1]).map(([k]) => k)).toEqual(["SYM:P", "SYM:B", "SYM:A"]);
    expect(use.get("SYM:A")).toBeCloseTo(2, 1);
  });

  it("survive anything found in the browser's storage", () => {
    for (const bad of [null, "", "x", "[]", "null", "7", '{"words":[1],"parts":{"a":"b"},"pins":{}}']) expect(readHabits(bad), String(bad)).toEqual(noHabits());
    const h = togglePin(countWord(countPart(noHabits(), "SYM:LR7D", NOW), "火星塞", NOW), "SYM:LR7D");
    expect(readHabits(JSON.stringify(h))).toEqual(h);
    expect(readHabits('{"words":{"0912345678":[1,1],"皮帶":[1,1]}}').words).toEqual({ 皮帶: [1, 1] });
  });
});
