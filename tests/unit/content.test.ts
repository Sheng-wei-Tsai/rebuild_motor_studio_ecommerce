import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import UsedBikesPage from "@/app/used-bikes/page";
import BikeDetailPage, { generateMetadata } from "@/app/used-bikes/[id]/page";
import { JournalCta, lineAddFriendUrl } from "@/components/journal/JournalCta";
import * as data from "@/lib/data";
import { brands, contentDecisions, newBikes, products, services, shopInfo, usedBikes } from "@/lib/data";
import { riderQuickReply } from "@/lib/line/client";
import type { UsedBike } from "@/types/content";
import demoMenu from "../../public/line/rich-menu.demo.json";

const DEMO_PATHS = ["/workshop", "/garage", "/orders", "/tech", "/line", "/admin"];

describe("business content", () => {
  it("keeps core shop identity available for SEO and contact flows", () => {
    expect(shopInfo.nameCn).toBe("好發達車業");
    expect(shopInfo.phone).toMatch(/2873-5552/);
    expect(shopInfo.addressCn).toContain("天母東路");
  });

  it("preserves the multi-brand service coverage from the prototype", () => {
    expect(brands.map((brand) => brand.name)).toEqual([
      "SYM",
      "KYMCO",
      "YAMAHA",
      "HONDA",
      "VESPA",
      "SUZUKI",
    ]);
    expect(services).toHaveLength(9);
  });

  it("does not silently represent unconfirmed content as verified", () => {
    expect(contentDecisions.some((item) => item.status === "needs-confirmation")).toBe(true);
    expect(contentDecisions.map((item) => item.key)).toContain("lineOfficialId");
    expect(contentDecisions.map((item) => item.key)).toContain("foundingStory");
  });

  it("carries no unconfirmed price, invented testimonial, prototype or guessed LINE ID", () => {
    expect(JSON.stringify(data)).not.toMatch(/NT\$|"price(Twd)?":\d|prototype|haofada"|@haofada/i);
    expect(data.testimonials).toEqual([]);
    for (const bike of newBikes) expect(bike, bike.id).not.toHaveProperty("priceTwd");
    for (const product of products) expect(product, product.id).not.toHaveProperty("price");
    expect(services.find((s) => s.id === "maintenance")?.price).toBe("現場報價");
    expect(services.find((s) => s.id === "emission-test")?.price).toBe("現場報價");
  });
});

describe("used bike inventory", () => {
  // Synthetic record: proves the page works once the owner supplies real stock.
  const bike: UsedBike = {
    id: "test-bike-125",
    lot: 1,
    brand: "SYM",
    nameCn: "測試車",
    nameEn: "TEST BIKE",
    year: 2020,
    price: 12345,
    mileageKm: 6789,
    displacementCc: 125,
    condition: "B",
    color: "#2E5234",
    tags: [],
  };
  const detail = (id: string) => BikeDetailPage({ params: Promise.resolve({ id }) });
  afterEach(() => {
    usedBikes.length = 0;
  });

  it("ships empty and points to the shop, real cases and an inquiry", () => {
    expect(usedBikes).toEqual([]);
    const html = renderToStaticMarkup(UsedBikesPage());
    expect(html).toContain("目前庫存請洽門市");
    expect(html).toContain('href="/cases?work=vespa-gts300-major-service"');
    expect(html).toContain('href="/booking?service=vespa-specialist"');
    expect(html).toContain(shopInfo.telHref);
    expect(html).not.toMatch(/NT\$|LOT #|FOR SALE|prototype/i);
  });

  it("lists one real bike with its own detail page", async () => {
    usedBikes.push(bike);
    const list = renderToStaticMarkup(UsedBikesPage());
    expect(list).toContain('href="/used-bikes/test-bike-125"');
    expect(list).toContain("NT$ 12,345");
    expect(list).not.toContain("目前庫存請洽門市");
    const page = renderToStaticMarkup(await detail(bike.id));
    expect(page).toContain("6,789 km");
    expect(page).toContain(shopInfo.telHref);
    expect(page).not.toMatch(/prototype/i);
    expect((await generateMetadata({ params: Promise.resolve({ id: bike.id }) })).title).toContain("測試車");
  });

  it("answers 404 for retired prototype URLs", async () => {
    await expect(detail("vespa-px150e-1978")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });
});

describe("LINE entry points", () => {
  beforeEach(() => vi.stubEnv("LINE_OFFICIAL_ACCOUNT_ID", ""));
  afterEach(() => vi.unstubAllEnvs());
  const cta = () => renderToStaticMarkup(createElement(JournalCta));

  it("offers the phone instead of a guessed account while the ID is unset", () => {
    expect(lineAddFriendUrl()).toBeNull();
    expect(cta()).not.toMatch(/line\.me|加入 LINE/);
    expect(cta()).toContain(shopInfo.telHref);
  });

  it("links to the confirmed account and ignores a malformed one", () => {
    vi.stubEnv("LINE_OFFICIAL_ACCOUNT_ID", " @confirmed1 ");
    expect(lineAddFriendUrl()).toBe("https://line.me/R/ti/p/%40confirmed1");
    expect(cta()).toContain("加入 LINE 詢問");
    for (const bad of ["@", "confirmed1", "@a b", "https://line.me/x"]) {
      vi.stubEnv("LINE_OFFICIAL_ACCOUNT_ID", bad);
      expect(lineAddFriendUrl(), bad).toBeNull();
    }
  });

  it("sends riders only to live pages from quick replies", () => {
    const paths = riderQuickReply("https://shop.test").items.map((i) => new URL(i.action.uri).pathname);
    expect(paths).toEqual(["/booking", "/check", "/journal", "/contact"]);
  });
});

describe("LINE rich menu", () => {
  const menu = JSON.parse(
    execFileSync(process.execPath, ["scripts/deploy-line-rich-menu.mjs", "--dry-run"], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, NODE_ENV: "test", NEXT_PUBLIC_SITE_URL: "https://shop.test" },
      stdio: ["ignore", "pipe", "ignore"],
    }),
  ) as typeof demoMenu;
  const targets = (m: typeof demoMenu) =>
    m.areas.map((a) => ({ label: a.action.label, path: new URL(a.action.uri).pathname, bounds: a.bounds }));

  it("has the six agreed entries, in the same place as the exported picture", () => {
    expect(targets(menu).map(({ label, path }) => [label, path])).toEqual([
      ["預約進廠", "/booking"],
      ["車況快篩", "/check"],
      ["維修日誌", "/journal"],
      ["保養指南", "/guide"],
      ["服務項目", "/services"],
      ["聯絡門市", "/contact"],
    ]);
    expect(targets(demoMenu)).toEqual(targets(menu));
  });

  it("covers the picture without overlaps and links only to existing live pages", () => {
    const { width, height } = menu.size;
    const png = readFileSync("public/line/rich-menu.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
    const areas = targets(menu);
    for (const [i, { bounds: a, path }] of areas.entries()) {
      expect(existsSync(`src/app${path}/page.tsx`), path).toBe(true);
      expect(DEMO_PATHS).not.toContain(path);
      for (const { bounds: b } of areas.slice(i + 1))
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    }
    expect(areas.reduce((sum, { bounds }) => sum + bounds.width * bounds.height, 0)).toBe(width * height);
  });
});
