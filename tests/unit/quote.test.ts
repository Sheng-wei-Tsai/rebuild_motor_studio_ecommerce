import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as route from "@/app/api/admin/quote/route";
import { OFFICIAL_PART_HOSTS, readCatalog } from "@/lib/guides";
import { readPack } from "@/lib/parts-search/file";
import { openCatalog, search } from "@/lib/parts-search/search";
import {
  addDays, bikeName, findBikes, labourName, listBikes, partFor, partKey, partTotal, QUOTE_LIMITS, quoteProblems, quoteText,
  quoteTotal, readPrice, readQty, totalLabel, validDay, type LabourLine, type PartLine, type Quote, type QuoteBike, type QuotePart,
} from "@/lib/quote";

const { parts: rows } = await readCatalog();
const catalog = openCatalog(await readPack());
const bikes = listBikes(catalog);
const findParts = (b: QuoteBike, text: string): QuotePart[] => search(catalog, text, { places: b.places }).ids.map((id) => partFor(catalog, id, b)!);
const listParts = (b: QuoteBike) => findParts(b, "");
const bike = bikes.find((b) => b.model === "活力 125 FX12T5")!;
const offered = listParts(bike);
const plug = offered.find((p) => p.partNo === "LR7D")!;
const battery = offered.find((p) => p.partNo === "GTX7A-BS")!;
const NOW = new Date("2026-12-25T17:00:00Z"); // already the 26th in Taipei
const part = (over: Partial<PartLine> = {}): PartLine => ({ part: plug, qty: "1", price: "250", ...over });
const work = (over: Partial<LabourLine> = {}): LabourLine => ({ id: "w1", name: "工資", price: "300", ...over });
const quote = (over: Partial<Quote> = {}): Quote => ({ bike, parts: [part()], labour: [work()], validUntil: "2027-01-02", ...over });

describe("amounts", () => {
  it("are whole NT dollars", () => {
    expect(readPrice("1200")).toEqual({ value: 1200 });
    expect(readPrice(" 1,200 ")).toEqual({ value: 1200 });
    expect(readPrice("１２００")).toEqual({ value: 1200 }); // a Chinese keyboard's full-width digits
    for (const bad of ["12.5", "-5", "1e3", "NT$300", "約300", "0x10", "+5"]) {
      expect(readPrice(bad).value, bad).toBeNull();
      expect(readPrice(bad).error, bad).toMatch(/整數/);
    }
  });

  it("treat a missing price as unknown, and a typed 0 as 0", () => {
    expect(readPrice("")).toEqual({ value: null });
    expect(readPrice("  ")).toEqual({ value: null });
    expect(readPrice("0")).toEqual({ value: 0 });
    expect(partTotal(part({ price: "" }))).toBeNull();
    expect(partTotal(part({ price: "0", qty: "2" }))).toBe(0);
  });

  it("stop at the limits", () => {
    expect(readPrice(String(QUOTE_LIMITS.price)).value).toBe(QUOTE_LIMITS.price);
    expect(readPrice(String(QUOTE_LIMITS.price + 1)).error).toMatch(/999,999/);
    expect(readQty("1").value).toBe(1);
    expect(readQty(String(QUOTE_LIMITS.qty)).value).toBe(QUOTE_LIMITS.qty);
    for (const bad of ["", "0", "100", "1.5", "-1", "二"]) expect(readQty(bad).error, bad).toMatch(/1 到 99/);
  });

  it("add up, and leave lines without a price out of the sum", () => {
    const full = { parts: [part({ qty: "2" })], labour: [work()] };
    expect(quoteTotal(full)).toEqual({ sum: 800, lines: 2, pending: 0 });
    expect(totalLabel(full)).toBe("合計 800 元");
    const short = { parts: [part({ qty: "2" }), part({ part: battery, price: "" })], labour: [work({ price: "" })] };
    expect(quoteTotal(short)).toEqual({ sum: 500, lines: 3, pending: 2 });
    expect(totalLabel(short)).toBe("合計 500 元（不完整，2 項待確認）");
    expect(totalLabel({ parts: [part({ price: "" })], labour: [] })).toBe("合計待確認");
    expect(totalLabel({ parts: [part({ price: "" })], labour: [] })).not.toContain("0");
  });
});

describe("what stops the copy", () => {
  const at = (q: Quote) => quoteProblems(q, NOW).map((p) => p.at);
  it("is an empty quote, an unclear number or no valid-until date; a missing price is not", () => {
    expect(at(quote())).toEqual([]);
    expect(at(quote({ parts: [part({ price: "" })] }))).toEqual([]);
    expect(at(quote({ parts: [], labour: [] }))).toEqual(["empty"]);
    expect(at(quote({ parts: [part({ qty: "0", price: "abc" })] }))).toEqual([`qty:${partKey(plug)}`, `price:${partKey(plug)}`]);
    expect(at(quote({ labour: [work({ name: " " })] }))).toEqual(["name:w1"]);
    expect(at(quote({ validUntil: "" }))).toEqual(["valid"]);
  });

  it("is too many lines", () => {
    expect(at(quote({ parts: Array.from({ length: QUOTE_LIMITS.parts + 1 }, () => part()) }))).toEqual(["empty"]);
    expect(at(quote({ labour: Array.from({ length: QUOTE_LIMITS.labour + 1 }, () => work()) }))).toEqual(["empty"]);
  });

  it("counts the date in Taipei, from today to 60 days ahead", () => {
    expect(validDay("2026-12-25", NOW)).toBe(false);
    expect(validDay("2026-12-26", NOW)).toBe(true);
    expect(validDay(addDays("2026-12-26", QUOTE_LIMITS.days), NOW)).toBe(true);
    expect(validDay(addDays("2026-12-26", QUOTE_LIMITS.days + 1), NOW)).toBe(false);
    for (const bad of ["", "2027-02-31x", "tomorrow"]) expect(validDay(bad, NOW)).toBe(false);
  });
});

describe("the text for LINE", () => {
  it("states each part number's source, the date and the consent line", () => {
    const text = quoteText(quote({ parts: [part({ qty: "2" }), part({ part: battery, price: "" })] }), NOW);
    expect(text).toContain("車款：三陽 活力 125 FX12T5");
    expect(text).toContain("估價日：2026/12/26（六）");
    expect(text).toContain("料號 LR7D\n　數量 2 × 250 = 500 元\n　來源：");
    expect(text).toContain("料號 GTX7A-BS\n　數量 1，單價待確認\n　來源：");
    expect(text.match(/來源：/g)).toHaveLength(2);
    expect(text).toContain("合計 800 元（不完整，1 項待確認）\n待確認的項目沒有算進合計。");
    expect(text).toContain("有效日：到 2027/01/02（六）\n追加項目先經同意。");
    const links = text.match(/https:\S+/g)!;
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(OFFICIAL_PART_HOSTS).toContain(new URL(link).hostname);
  });

  it("says so when the bike is not in the catalogue, and needs no parts", () => {
    const text = quoteText(quote({ bike: null, parts: [] }), NOW);
    expect(text).toContain("目錄未收錄，請以車身號碼核對");
    expect(text).not.toContain("料號");
    expect(text).toContain("追加項目先經同意。");
  });

  it("hides a phone number or plate typed into a labour line", () => {
    const name = labourName(work({ name: "換油 0912345678" }));
    expect(name).not.toContain("0912345678");
    expect(quoteText(quote({ labour: [work({ name: "換油 0912345678" })] }), NOW)).not.toContain("0912345678");
    expect(labourName(work({ name: "工".repeat(80) })).length).toBeLessThanOrEqual(QUOTE_LIMITS.name);
  });

  it("fits one LINE message at the limit of every field", () => {
    const longest = bikes.map((b) => ({ b, parts: listParts(b) }))
      .map(({ b, parts }) => quoteText(quote({
        bike: b,
        parts: [...parts].sort((x, y) => JSON.stringify(y).length - JSON.stringify(x).length).slice(0, QUOTE_LIMITS.parts).map((p) => part({ part: p, qty: "99", price: "999999" })),
        labour: Array.from({ length: QUOTE_LIMITS.labour }, () => work({ name: "工".repeat(QUOTE_LIMITS.name), price: "999999" })),
      }), NOW).length);
    expect(Math.max(...longest)).toBeLessThan(5000);
  });
});

describe("finding a bike and its parts", () => {
  const models = (text: string) => findBikes(bikes, text, null).map((b) => b.model);
  it("takes a name, a series or a type code, and offers no near match", () => {
    expect(models("fx12t5")).toEqual(["活力 125 FX12T5"]);
    expect(models("gp 125")).toEqual(expect.arrayContaining(["GP125", "GP125 SJ25ZA"]));
    expect(models("六代勁戰")).toEqual(models("勁戰"));
    expect(models("勁戰").length).toBeGreaterThan(5);
    expect(models("gp 180")).toEqual([]);
    expect(models("Vespa")).toEqual([]);
    expect(findBikes(bikes, "", "SUZUKI").every((b) => b.brand === "SUZUKI")).toBe(true);
  });

  it("matches the shop's words to the catalogue's", () => {
    const force = bikes.find((b) => b.model === "NXC125N 1MS3")!;
    expect(listParts(force).length).toBeGreaterThan(600);
    const pads = findParts(force, "來令片");
    expect(pads.length).toBeGreaterThan(0);
    for (const p of pads) expect(p.item).toMatch(/[剎煞]車[片塊]組/);
    expect(findParts(bike, "電瓶").every((p) => /電瓶/.test(p.item))).toBe(true);
    expect(findParts(bike, "lr7d")).toEqual([plug]);
    expect(findParts(bike, "排氣管")).toEqual([]);
  });

  it("keeps the source and page of every row", () => {
    const id = (brand: string, model: string, p: { partNo: string; item: string }) => JSON.stringify([brand, model, p.partNo, p.item]);
    const printed = new Map<string, typeof rows>();
    for (const r of rows) printed.set(id(r.brand, r.model, r), [...(printed.get(id(r.brand, r.model, r)) ?? []), r]);
    for (const b of bikes) for (const p of listParts(b)) {
      const own = printed.get(id(b.brand, b.model, p))!;
      expect([p.source, p.url]).toEqual([own[0].source, own[0].url]);
      expect(p.pages).toEqual([...new Set(own.map((r) => Number(r.url.split("#page=")[1] ?? 0)).filter(Boolean))].sort((x, y) => x - y));
    }
    const other = catalog.parts.find((p) => p.brand === "YAMAHA")!;
    expect(partFor(catalog, other.id, bike)).toBeNull(); // not listed for this bike
  });

  it("names every bike once", () => {
    expect(new Set(bikes.map(bikeName)).size).toBe(bikes.length);
    expect(bikes.reduce((n, b) => n + listParts(b).length, 0)).toBe(bikes.reduce((n, b) => n + b.count, 0));
  });
});

describe("/api/admin/quote", () => {
  const ADMIN = randomBytes(32).toString("hex");
  const get = (query = "", headers: Record<string, string> = { authorization: `Bearer ${ADMIN}` }) =>
    route.GET(new Request(`http://localhost/api/admin/quote${query}`, { headers }));
  beforeEach(() => {
    vi.stubEnv("JOURNAL_ADMIN_TOKEN", ADMIN);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no network in this test"); }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is closed signed out, and in production without a token", async () => {
    expect((await get("", {})).status).toBe(401);
    expect((await get("?brand=SYM&model=x", { authorization: "Bearer wrong" })).status).toBe(401);
    vi.stubEnv("JOURNAL_ADMIN_TOKEN", "");
    vi.stubEnv("NODE_ENV", "production");
    expect((await get()).status).toBe(503);
  });

  it("returns the catalogue without a price, and an empty 304 for the hash the page already has", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const text = await res.text();
    expect(text).not.toMatch(/price|cost|NT\$|"qty"/i);
    expect(JSON.parse(text).catalog).toEqual(await readPack());

    const tag = res.headers.get("etag")!;
    for (const known of [tag, `W/${tag}`, `"old", ${tag}`]) {
      const again = await get("", { authorization: `Bearer ${ADMIN}`, "if-none-match": known });
      expect([again.status, await again.text(), again.headers.get("etag")]).toEqual([304, "", tag]);
    }
    expect((await get("", { authorization: `Bearer ${ADMIN}`, "if-none-match": '"old"' })).status).toBe(200);
    // Knowing the hash is not a sign-in.
    const out = await get("", { "if-none-match": tag });
    expect(out.status).toBe(401);
    expect(out.headers.get("cache-control")).toContain("no-store");
    expect(await out.text()).not.toContain("parts");
  });

  it("has no way to receive a quote", () => {
    expect(Object.keys(route).filter((k) => /^(POST|PUT|PATCH|DELETE)$/.test(k))).toEqual([]);
  });
});

it("the page keeps nothing of a quote and asks for nobody's details", () => {
  const code = ["QuoteDesk.tsx", "QuoteAdmin.tsx", "FindBike.tsx", "FindParts.tsx", "shared.tsx"].map((f) => readFileSync(`src/app/admin/quote/${f}`, "utf8")).join("\n") + readFileSync("src/lib/quote.ts", "utf8");
  // Common parts and words are kept by parts-search/useHabits.ts, tested in parts-search.test.ts.
  expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|sendBeacon/);
  expect(code).not.toMatch(/type="tel"|name="(phone|plate|customer)"/);
});
