import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/check/route";
import { GET as llmsTxt } from "@/app/llms.txt/route";
import sitemap from "@/app/sitemap";
import { lookupCatalog, OFFICIAL_SOURCES } from "@/lib/check/catalog-lookup";
import { diagnose } from "@/lib/check/diagnose";
import { bookingPrefill, DISCLAIMER, POPULAR_BIKES, SYMPTOMS, type Symptom } from "@/lib/check/options";
import { createRateLimiter } from "@/lib/check/rate-limit";
import { redactPersonal } from "@/lib/check/redact";
import { services } from "@/lib/data";
import { getGuide, OFFICIAL_PART_HOSTS } from "@/lib/guides";

const csv = readFileSync("data/hfd-parts.csv", "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.split(","));
const PRICE = /NT\s?\$|\$\s?\d|\d\s*(元|塊)/;
const [COLD, LAUNCH, BRAKE, NOISE, BATTERY, ROUTINE, EMISSION] = SYMPTOMS;

beforeEach(() => {
  for (const key of ["GEMINI_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) vi.stubEnv(key, "");
});
afterEach(() => vi.unstubAllEnvs());

const rowsOf = async (bike: string) => (await lookupCatalog(bike)).specs.flatMap((g) => g.rows);
const partsOf = async (bike: string, category: string) =>
  (await lookupCatalog(bike)).specs.find((g) => g.category === category)?.rows.map((r) => r.partNo) ?? [];

describe("the parts catalogue", () => {
  it("holds only the five manufacturer sources, each on its own official domain", () => {
    expect(csv).toHaveLength(4588);
    expect(new Set(csv.map((c) => c[4]))).toEqual(new Set(OFFICIAL_SOURCES));
    expect(OFFICIAL_SOURCES).toHaveLength(5);
    for (const [, , , , , url] of csv) {
      expect(new URL(url).protocol).toBe("https:");
      expect(OFFICIAL_PART_HOSTS).toContain(new URL(url).hostname);
    }
  });
});

describe("catalog lookup", () => {
  it.each(["勁戰", "一代勁戰", "六代勁戰", "七代勁戰", "NXC125", "GQR125", "迪爵", "全新迪爵", "JET SL", "JET SR", "活力", "GP125", "Many", "雷霆", "SUI", "Saluto", "Swish", "Address", "JOG", "KRV"])(
    "%s returns only rows that exist in the CSV under a Taiwan manufacturer source",
    async (bike) => {
      const rows = await rowsOf(bike);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(OFFICIAL_SOURCES).toContain(row.source);
        for (const m of row.models) {
          expect(OFFICIAL_PART_HOSTS).toContain(new URL(m.url).hostname);
          expect(csv.some((c) => c[0] === row.brand && c[1] === row.partNo && c[3] === m.model && c[4] === row.source && c[5] === m.url)).toBe(true);
        }
      }
    },
  );

  it("covers plug, battery, belt, filter and brakes for 勁戰 and explains the generation gap", async () => {
    const result = await lookupCatalog("六代勁戰");
    expect(result.specs.map((g) => g.category)).toEqual(expect.arrayContaining(["火星塞", "電瓶", "傳動皮帶", "空氣濾清器", "煞車來令片"]));
    expect(result.note).toMatch(/代/);
    expect(result.missing).toContain("機油");
  });

  it("separates 迪爵 from 全新迪爵, and gear oil from engine oil", async () => {
    for (const r of await rowsOf("迪爵")) for (const m of r.models) expect(m.model).toMatch(/^迪爵/);
    for (const r of await rowsOf("全新迪爵")) for (const m of r.models) expect(m.model).toMatch(/^全新迪爵/);
    expect(await partsOf("GP125", "機油")).toContain("08401-08-2");
    expect(await partsOf("Many", "齒輪油")).toContain("08201-C110-A");
    expect(await partsOf("Many", "機油")).not.toContain("08201-C110-A");
    expect(await partsOf("SUI", "火星塞")).toContain("CPR7EA-9");
  });

  it("narrows to the displacement or type code the rider typed", async () => {
    for (const r of await rowsOf("Many 110")) for (const m of r.models) expect(m.model).toContain("110");
    for (const r of await rowsOf("勁戰 B8R9")) for (const m of r.models) expect(m.model).toContain("B8R9");
  });

  it("reports an honest gap for 偉士牌 and unknown bikes", async () => {
    for (const bike of ["偉士牌", "老偉士 Vespa PX150"]) {
      const vespa = await lookupCatalog(bike);
      expect(vespa.specs).toEqual([]);
      expect(vespa.note).toMatch(/沒有.*偉士牌/);
      expect(vespa.guideSlug).toBe("vespa-classic-repair-taipei");
    }
    for (const bike of ["不存在的車", "125", "ABS"]) {
      const unknown = await lookupCatalog(bike);
      expect(unknown.specs).toEqual([]);
      expect(unknown.note).toMatch(/沒有/);
    }
  });

  it("never exposes Webike, NCY or overseas data for any suggested bike", async () => {
    for (const bike of POPULAR_BIKES) expect(JSON.stringify(await lookupCatalog(bike))).not.toMatch(/webike|ncy|XILLA/i);
  });
});

describe("redaction", () => {
  it.each(["ABC-1234", "ABC1234", "abc 1234", "ＡＢＣ－１２３４", "ABC-123", "ABC123", "123-ABC", "AB3-456", "0912-345-678", "0912345678", "+886 912 345 678", "(02) 2873-5552", "0228735552", "a.rider@mail.test"])(
    "removes %s",
    (secret) => {
      const out = redactPersonal(`車子${secret}發不動`);
      expect(out).not.toContain(secret);
      expect(out).not.toMatch(/\d{3}/);
      expect(out).toMatch(/^車子［.*已隱藏］發不動$/);
    },
  );
  it.each(["NXC125", "GQR125", "GP125", "GP 125", "VJR125", "JET SL 125", "SUI 125", "Many 110", "騎了 12000 公里", "每 5000-6000 公里換", "怠速 1500 轉"])("keeps %s", (text) => {
    expect(redactPersonal(text)).toBe(text);
  });
});

describe("grounded diagnosis", () => {
  const combos: [string, Symptom[], number | undefined, string, string][] = [
    ["六代勁戰", [LAUNCH], 12000, "soon", "repair"],
    ["迪爵", [ROUTINE], 5000, "routine", "maintenance"],
    ["GP125", [EMISSION], undefined, "routine", "emission-test"],
    ["SUI", [BRAKE, ROUTINE], 20000, "safety", "repair"],
    ["Many", [COLD, BATTERY], 800, "soon", "roadside"],
    ["偉士牌", [COLD], undefined, "soon", "vespa-specialist"],
    ["沒聽過的車", [NOISE], 35000, "soon", "repair"],
    ["JET SL", [...SYMPTOMS], 9999, "safety", "roadside"],
  ];
  it.each(combos)("%s + %j", async (bikeModel, symptoms, mileageKm, urgency, service) => {
    const r = await diagnose({ bikeModel, symptoms, mileageKm });
    expect(r.causes).toHaveLength(3);
    expect(new Set(r.causes.map((c) => c.title)).size).toBe(3);
    for (const c of r.causes) expect(c.why && c.check).toBeTruthy();
    expect(r.urgency.level).toBe(urgency);
    expect(r.recommendedServiceId).toBe(service);
    expect(services.map((s) => s.id)).toContain(r.recommendedServiceId);
    expect(r.relatedGuides.length).toBeGreaterThan(0);
    for (const g of r.relatedGuides) expect(getGuide(g.slug)?.title).toBe(g.title);
    if (mileageKm === undefined) expect(r.mileageChecklist).toBeNull();
    else expect(r.mileageChecklist!.items.length).toBeGreaterThanOrEqual(3);
    expect(r.disclaimer).toBe(DISCLAIMER);
    expect(r.engine).toBe("rules");
    expect(JSON.stringify(r)).not.toMatch(PRICE);
  });

  it("gives three causes for every symptom and never blames a belt on a classic Vespa", async () => {
    for (const s of SYMPTOMS) {
      for (const bike of ["勁戰", "偉士牌", "沒聽過的車"]) expect((await diagnose({ bikeModel: bike, symptoms: [s] })).causes).toHaveLength(3);
      const vespa = await diagnose({ bikeModel: "偉士牌", symptoms: [s], mileageKm: 12000 });
      expect(JSON.stringify([vespa.causes, vespa.mileageChecklist])).not.toMatch(/皮帶|普利珠/);
    }
  });

  it("changes the checklist at each mileage bracket", async () => {
    const titles = await Promise.all(
      [999, 1000, 5000, 10000, 20000].map(async (mileageKm) => (await diagnose({ bikeModel: "勁戰", symptoms: [ROUTINE], mileageKm })).mileageChecklist!.title),
    );
    expect(new Set(titles).size).toBe(5);
  });

  it("raises urgency for danger words in the note, but not when they are negated", async () => {
    const level = async (note: string) => (await diagnose({ bikeModel: "勁戰", symptoms: [ROUTINE], note })).urgency.level;
    expect(await level("停車後有漏油")).toBe("safety");
    expect(await level("沒有漏油")).toBe("routine");
  });

  it("redacts the note and bike, and keeps free text out of the booking URL", async () => {
    const r = await diagnose({ bikeModel: "勁戰 ABC1234", symptoms: [LAUNCH], mileageKm: 12000, note: "車牌 ABC-1234 電話 0912345678 上坡會抖" });
    expect(r.note).toContain("上坡會抖");
    const all = JSON.stringify(r) + decodeURIComponent(r.bookingHref);
    expect(all).not.toMatch(/ABC-?1234|0912345678/);
    const url = new URL(r.bookingHref, "https://shop.test");
    expect(url.pathname).toBe("/booking");
    expect(url.searchParams.get("service")).toBe("repair");
    expect(url.searchParams.get("bike")).toBe("勁戰");
    expect(url.searchParams.get("note")).toContain(LAUNCH);
    expect(url.searchParams.get("note")).toContain("12,000 km");
    expect(url.searchParams.get("note")).not.toContain("上坡");
  });
});

describe("Gemini enhancement", () => {
  const input = { bikeModel: "六代勁戰", symptoms: [LAUNCH], mileageKm: 12000, note: "ABC1234 打 0912345678" };
  const reply = (change: { summary?: string; why?: string } = {}) => ({
    summary: change.summary ?? "起步抖動多半和傳動有關，建議先開蓋檢查。",
    causes: [0, 1, 2].map(() => ({ why: change.why ?? "粉塵累積會讓接合不順。", check: "請師傅開蓋後一起看磨耗。" })),
  });
  const run = async (body: unknown) => {
    const fetchImpl = vi.fn(async (...args: Parameters<typeof fetch>) => {
      void args;
      return Response.json({ candidates: [{ content: { parts: [{ text: typeof body === "string" ? body : JSON.stringify(body) }] } }] });
    });
    const result = await diagnose(input, { apiKey: "dummy", fetchImpl });
    return { result, fetchImpl };
  };

  it("uses clean wording but keeps rule-based titles, urgency and specs; sends no personal data", async () => {
    const base = await diagnose(input);
    const { result, fetchImpl } = await run(reply());
    expect(result.engine).toBe("gemini");
    expect(result.summary).toBe(reply().summary);
    expect(result.causes.map((c) => c.title)).toEqual(base.causes.map((c) => c.title));
    expect(result.catalog).toEqual(base.catalog);
    expect(result.urgency).toEqual(base.urgency);
    expect(String(fetchImpl.mock.calls[0][1]?.body)).not.toMatch(/ABC-?1234|0912345678/);
  });

  it.each([
    ["price", reply({ why: "換皮帶約 NT$800。" })],
    ["price in words", reply({ why: "大概三千元可以處理。" })],
    ["bare number", reply({ why: "大約 1500 就能修好。" })],
    ["invented part number", reply({ why: "請改用 B8R-E7641-99。" })],
    ["guarantee", reply({ summary: "保證是皮帶壞掉。" })],
    ["false reassurance", reply({ summary: "可以繼續騎，不用檢查。" })],
    ["wrong shape", { summary: "好", causes: [] }],
    ["null", "null"],
    ["not JSON", "抱歉"],
  ])("falls back to rules on %s", async (_name, body) => {
    const { result } = await run(body);
    expect(result).toEqual(await diagnose(input));
  });

  it("falls back on network errors and timeouts", async () => {
    const base = await diagnose(input);
    const boom = vi.fn(async () => { throw new Error("offline"); });
    expect(await diagnose(input, { apiKey: "dummy", fetchImpl: boom })).toEqual(base);
    const hang = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
    expect(await diagnose(input, { apiKey: "dummy", fetchImpl: hang, timeoutMs: 5 })).toEqual(base);
  });
});

describe("POST /api/check", () => {
  let ip = 0;
  const post = (body: unknown, address = `192.0.2.${++ip}`) =>
    POST(new Request("https://shop.test/api/check", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": address },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }));
  const good = { bikeModel: "勁戰", mileageKm: 12000, symptoms: [LAUNCH], note: "ABC1234 會抖" };

  it("returns an uncached, redacted result", async () => {
    const res = await post(good);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(text).not.toContain("ABC1234");
    expect(JSON.parse(text).causes).toHaveLength(3);
  });

  it.each([
    ["broken JSON", "{"],
    ["null", null],
    ["missing bike", { ...good, bikeModel: undefined }],
    ["blank bike", { ...good, bikeModel: "  " }],
    ["plate only", { ...good, bikeModel: "ABC-1234" }],
    ["long bike", { ...good, bikeModel: "x".repeat(41) }],
    ["no symptoms", { ...good, symptoms: [] }],
    ["unknown symptom", { ...good, symptoms: ["會飛"] }],
    ["symptoms not a list", { ...good, symptoms: LAUNCH }],
    ["negative mileage", { ...good, mileageKm: -1 }],
    ["text mileage", { ...good, mileageKm: "12000" }],
    ["huge mileage", { ...good, mileageKm: 1_000_000 }],
    ["long note", { ...good, note: "字".repeat(201) }],
    ["huge body", { ...good, extra: "x".repeat(5000) }],
  ])("rejects %s with 400", async (_name, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await res.json()).error).toBeTruthy();
  });

  it("limits repeated requests from one address only", async () => {
    let last = 200;
    for (let i = 0; i < 40 && last === 200; i++) last = (await post(good, "198.51.100.7")).status;
    expect(last).toBe(429);
    expect((await post(good, "198.51.100.8")).status).toBe(200);
  });

  it("rate limiter frees the window and stays bounded", () => {
    const allow = createRateLimiter({ limit: 2, windowMs: 1000, maxKeys: 2 });
    expect([allow("a", 0), allow("a", 1), allow("a", 2)]).toEqual([true, true, false]);
    expect(allow("a", 1001)).toBe(true);
    expect([allow("b", 1002), allow("c", 1003), allow("d", 1004)]).toEqual([true, true, true]);
  });
});

describe("booking handoff and discovery", () => {
  it("cleans booking query values and finds the brand", () => {
    expect(bookingPrefill({ bike: "六代勁戰", note: "症狀：起步抖動" })).toEqual({ bike: "六代勁戰", note: "症狀：起步抖動", brandId: "yamaha" });
    const dirty = bookingPrefill({ bike: ["迪爵 ABC1234", "x"], note: `0912345678\n\u0000${"長".repeat(500)}` });
    expect(dirty.bike).toBe("迪爵");
    expect(dirty.brandId).toBe("sym");
    expect(dirty.note).not.toMatch(/0912345678|\n|\u0000/);
    expect(dirty.note.length).toBeLessThanOrEqual(160);
    expect(bookingPrefill({})).toEqual({ bike: "", note: "", brandId: "" });
  });

  it("lists /check in the sitemap and llms.txt", async () => {
    expect((await sitemap()).some((e) => e.url.endsWith("/check"))).toBe(true);
    expect(await (await llmsTxt()).text()).toMatch(/\/check\)/);
  });
});
