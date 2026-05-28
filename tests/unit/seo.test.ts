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
