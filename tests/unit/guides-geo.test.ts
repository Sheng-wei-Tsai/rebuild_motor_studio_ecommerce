import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as llmsTxt } from "@/app/llms.txt/route";
import sitemap from "@/app/sitemap";
import { services } from "@/lib/data";
import {
  GUIDES,
  OFFICIAL_PART_HOSTS,
  buildGuideSchemas,
  getGuide,
  loadGuideParts,
  missingPartCategories,
  partsFaq,
  postsForGuide,
  relatedGuides,
} from "@/lib/guides";
import { GBP_MAX, THREADS_MAX, buildGbpPost, buildThreadsPost, generateJournalCopy } from "@/lib/journal/copywriter";
import { listPublishedPosts, resetMemoryJournalStore } from "@/lib/journal/store";
import { buildLocalBusinessSchema } from "@/lib/seo";

const BASE = "https://shop.test";
const AREAS = ["天母", "天母東路", "石牌", "蘭雅", "芝山", "士林", "北投", "榮總周邊"];
const REQUIRED = [
  "tianmu-exhaust-inspection",
  "cygnus-maintenance-tianmu",
  "duke-jetsl-commuter-care",
  "vespa-classic-repair-taipei",
  "tianmu-scooter-wont-start",
  "10000km-major-service-guide",
];
const csv = readFileSync("data/hfd-parts.csv", "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.split(","));

beforeEach(() => {
  resetMemoryJournalStore();
  for (const key of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY", "SHOP_SOCIAL_URLS"]) vi.stubEnv(key, "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", BASE);
});
afterEach(() => vi.unstubAllEnvs());

describe("guides", () => {
  it("publishes 6–8 guides including every required slug", () => {
    expect(GUIDES.length).toBeGreaterThanOrEqual(6);
    expect(GUIDES.length).toBeLessThanOrEqual(8);
    expect(GUIDES.map((g) => g.slug)).toEqual(expect.arrayContaining(REQUIRED));
    expect(getGuide("nope")).toBeUndefined();
  });

  it.each(GUIDES.map((g) => [g.slug, g] as const))("%s has FAQs, a bookable service and no prices", (_slug, guide) => {
    expect(guide.faqs.length).toBeGreaterThanOrEqual(3);
    for (const f of guide.faqs) {
      expect(f.q.trim()).not.toBe("");
      expect(f.a.trim()).not.toBe("");
    }
    expect(services.map((s) => s.id)).toContain(guide.serviceId);
    expect(JSON.stringify(guide)).not.toMatch(/NT\s?\$|\d\s*(元|塊)/);
  });

  it.each(GUIDES.map((g) => [g.slug, g] as const))("%s emits FAQPage, Service and BreadcrumbList", async (_slug, guide) => {
    const rows = await loadGuideParts(guide);
    const faqs = [...guide.faqs, ...partsFaq(guide, rows)];
    const schemas = JSON.parse(JSON.stringify(buildGuideSchemas(guide, faqs, BASE)));
    const by = (t: string) => schemas.find((s: { "@type": string }) => s["@type"] === t);
    expect(schemas.every((s: Record<string, string>) => s["@context"] === "https://schema.org")).toBe(true);
    expect(by("FAQPage").mainEntity).toHaveLength(faqs.length);
    expect(by("FAQPage").mainEntity[0].acceptedAnswer.text).toBeTruthy();
    expect(by("Service").provider.name).toContain("好發達車業");
    expect(by("Service").provider.address.streetAddress).toContain("天母東路8巷99號");
    expect(by("BreadcrumbList").itemListElement.map((i: { position: number }) => i.position)).toEqual([1, 2, 3]);
    expect(by("BreadcrumbList").itemListElement[2].item).toBe(`${BASE}/guide/${guide.slug}`);
  });

  const modelGuides = GUIDES.filter((g) => g.parts);
  it.each(modelGuides.map((g) => [g.slug, g] as const))("%s shows only rows that exist in the CSV, from official Taiwan hosts", async (_slug, guide) => {
    const rows = await loadGuideParts(guide);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows)
      for (const m of row.models) {
        expect(OFFICIAL_PART_HOSTS).toContain(new URL(m.url).hostname);
        expect(
          csv.some(([brand, no, , model, , url]) => brand === row.brand && no === row.partNo && model === m.model && url === m.url),
        ).toBe(true);
      }
  });

  it("covers the four big Taiwan consumable categories for 勁戰 and keeps each code on its own part", async () => {
    const rows = await loadGuideParts(getGuide("cygnus-maintenance-tianmu")!);
    expect(new Set(rows.map((r) => r.category))).toEqual(new Set(["火星塞", "電瓶", "傳動皮帶", "空氣濾清器"]));
    const belt = rows.find((r) => r.partNo === "B8R-E7641-00")!;
    expect(belt.models.map((m) => m.model)).toContain("GQR125A B8R1");
    expect(belt.models.map((m) => m.model)).not.toContain("NXC125N 1MS1");
    expect(rows.some((r) => /蓋|盒|箱/.test(r.item))).toBe(false);
  });

  it("reports categories the official data does not cover", async () => {
    const rows = await loadGuideParts(getGuide("duke-jetsl-commuter-care")!);
    expect(rows.flatMap((r) => r.models.map((m) => m.model)).some((m) => m.startsWith("JET SL"))).toBe(true);
    expect(missingPartCategories(rows)).toEqual(["傳動皮帶", "空氣濾清器", "機油／齒輪油"]);
  });

  it("links posts and guides both ways, model matches first", async () => {
    expect(relatedGuides({ bikeModel: "六代勁戰", serviceTags: ["換機油"] })[0].slug).toBe("cygnus-maintenance-tianmu");
    expect(relatedGuides({ bikeModel: "JET SL", serviceTags: [] }).map((g) => g.slug)).toEqual(["duke-jetsl-commuter-care"]);
    expect(relatedGuides({ bikeModel: "", serviceTags: ["電瓶"] }).map((g) => g.slug)).toContain("tianmu-scooter-wont-start");
    expect(relatedGuides({ bikeModel: "", serviceTags: [] })).toEqual([]);
    const posts = await listPublishedPosts();
    expect(postsForGuide(getGuide("vespa-classic-repair-taipei")!, posts)[0].bikeModel).toBe("偉士牌");
    expect(postsForGuide(getGuide("cygnus-maintenance-tianmu")!, posts)).toEqual([]);
  });

  it("lists every guide in the sitemap", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toContain(`${BASE}/guide`);
    for (const g of GUIDES) expect(urls).toContain(`${BASE}/guide/${g.slug}`);
  });
});

describe("/llms.txt", () => {
  it("serves a plain-text shop summary with guides and live posts", async () => {
    const res = await llmsTxt();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    const text = await res.text();
    for (const s of ["# 好發達車業", "台北市士林區天母東路8巷99號", "(02) 2873-5552", "09:30-20:00", ...AREAS, "/services", "/cases", "/booking"])
      expect(text).toContain(s);
    for (const s of services) expect(text).toContain(s.nameCn);
    for (const g of GUIDES) expect(text).toContain(`${BASE}/guide/${g.slug}`);
    for (const p of await listPublishedPosts()) expect(text).toContain(`${BASE}/journal/${p.slug}`);
    expect(text).not.toMatch(/NT\$/);
  });
});

describe("social copy", () => {
  const input = {
    rawNotes: "勁戰 ABC-1234 換機油，車主 0912-345-678\n皮帶還很新，傳動清潔完成",
    photoCount: 2,
    batchDate: "2026-12-20",
  };

  it("is deterministic without a Gemini key and redacts plates and phones", async () => {
    const network = vi.fn();
    const a = await generateJournalCopy(input, { fetchImpl: network });
    expect(await generateJournalCopy(input, { fetchImpl: network })).toEqual(a);
    expect(network).not.toHaveBeenCalled();
    for (const text of [a.gbpPost, a.threadsPost]) {
      expect(text).toContain("勁戰");
      expect(text).toContain("天母");
      expect(text).toContain("皮帶還很新");
      expect(text).not.toMatch(/ABC-?1234|0912/);
      expect(text).not.toMatch(/NT\s?\$|\d\s*(元|塊)/);
    }
    expect(a.gbpPost).toContain("預約");
    expect(a.threadsPost).toContain("我");
  });

  it("drops quoted amounts but keeps the rest of the note", () => {
    const source = { rawNotes: "換電瓶，工資 NT$1,200，充電正常", bikeModel: "", serviceTags: ["電瓶"] };
    for (const text of [buildGbpPost(source), buildThreadsPost(source)]) {
      expect(text).toContain("充電正常");
      expect(text).not.toMatch(/1,200|200|NT/);
    }
  });

  it("stays inside the platform limits, keeps the booking link and survives empty notes", () => {
    const long = { rawNotes: "檢查傳動。".repeat(300), bikeModel: "車".repeat(40), serviceTags: ["大保養", "換機油", "傳動清潔", "皮帶"] };
    const gbp = buildGbpPost(long, { bookingUrl: `${BASE}/booking` });
    expect(gbp.length).toBeLessThanOrEqual(GBP_MAX);
    expect(GBP_MAX).toBeLessThanOrEqual(220);
    expect(gbp).toContain(`${BASE}/booking`);
    expect(buildThreadsPost(long).length).toBeLessThanOrEqual(THREADS_MAX);
    const empty = { rawNotes: "", bikeModel: "", serviceTags: [] };
    expect(buildGbpPost(empty)).not.toMatch(/undefined|\n\n\n/);
    expect(buildThreadsPost(empty)).not.toMatch(/undefined|\n\n\n/);
    // An unknown bike must not be described as anything the owner did not say.
    expect(buildThreadsPost(empty)).not.toContain("通勤");
  });

  it("redacts a plate typed into the model field", () => {
    const source = { rawNotes: "", bikeModel: "勁戰 ABC-1234", serviceTags: [] };
    expect(buildGbpPost(source) + buildThreadsPost(source)).not.toContain("ABC-1234");
  });
});

describe("local business schema for GEO", () => {
  it("lists neighbourhoods and a service catalog without unconfirmed prices", () => {
    const schema = buildLocalBusinessSchema();
    expect(schema.areaServed).toEqual(expect.arrayContaining(AREAS));
    expect(schema.hasOfferCatalog["@type"]).toBe("OfferCatalog");
    expect(schema.hasOfferCatalog.itemListElement.map((o) => o.itemOffered.name)).toEqual(services.map((s) => s.nameCn));
    expect(JSON.stringify(schema.hasOfferCatalog)).not.toContain("NT$");
  });

  it("emits sameAs only for configured https URLs", () => {
    expect(buildLocalBusinessSchema()).not.toHaveProperty("sameAs");
    vi.stubEnv("SHOP_SOCIAL_URLS", "https://social.test/shop, not-a-url, http://insecure.test");
    expect(buildLocalBusinessSchema().sameAs).toEqual(["https://social.test/shop"]);
  });
});
