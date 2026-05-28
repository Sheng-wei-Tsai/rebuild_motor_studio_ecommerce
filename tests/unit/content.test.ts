import { describe, expect, it } from "vitest";
import { brands, contentDecisions, services, shopInfo, usedBikes } from "@/lib/data";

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

  it("keeps inventory IDs unique and route-safe", () => {
    const ids = usedBikes.map((bike) => bike.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true);
  });
});
