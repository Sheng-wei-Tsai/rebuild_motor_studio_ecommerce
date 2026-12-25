import { describe, expect, it } from "vitest";
import { buildLocalBusinessSchema } from "@/lib/seo";

describe("local business schema", () => {
  it("outputs structured data with required LocalBusiness fields", () => {
    const schema = buildLocalBusinessSchema();

    expect(schema["@type"]).toBe("MotorcycleRepair");
    expect(schema.name).toContain("好發達");
    expect(schema.address.streetAddress).toContain("天母東路");
    expect(schema.openingHoursSpecification).toHaveLength(3);
    expect(schema.telephone).toContain("2873");
  });
});

it("identifies one bilingual shop and links every service to the same provider", () => {
  const shop = buildLocalBusinessSchema();
  expect(shop.alternateName).toContain("HAOFADA");
  expect(shop.telephone).toBe("+886228735552");
  expect(shop.hasMap).toContain(encodeURIComponent(shop.address.streetAddress));
  expect(shop.image).toMatch(/^https?:\/\//);
  expect(shop.subjectOf.map((page) => page.inLanguage)).toEqual(["zh-Hant", "en"]);
  expect(shop).not.toHaveProperty("priceRange");
  for (const { itemOffered } of shop.hasOfferCatalog.itemListElement) {
    expect(itemOffered.provider["@id"]).toBe(shop["@id"]);
    expect(itemOffered.alternateName).toMatch(/[a-z]/i);
    expect(itemOffered.url).toContain("/en/booking?service=");
  }
});
