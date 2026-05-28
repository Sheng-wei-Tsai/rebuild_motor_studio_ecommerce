import { describe, expect, it } from "vitest";
import { materialMovements, materialParts } from "@/lib/materials-data";
import { buildWeeklyMaterialReport, filterMaterials, getLowStockAlerts, recordMaterialSale } from "@/lib/materials";

describe("materials inventory", () => {
  it("keeps material SKUs unique and includes compatibility data", () => {
    const skus = materialParts.map((part) => part.sku);

    expect(new Set(skus).size).toBe(skus.length);
    expect(materialParts.length).toBeGreaterThanOrEqual(24);
    expect(materialParts.every((part) => part.fitments.length > 0)).toBe(true);
  });

  it("tracks supplier images and sourced part numbers for verified materials", () => {
    const sourced = materialParts.filter((part) => part.imageUrl);

    expect(sourced.length).toBeGreaterThanOrEqual(5);
    expect(sourced.every((part) => part.imageSourceUrl?.startsWith("https://exp.webike.tw"))).toBe(true);
    expect(sourced.every((part) => part.oemPartNumber !== "待確認原廠料號")).toBe(true);
    expect(materialParts.some((part) => part.brand === "KOSO" && part.sourceStatus === "verified-supplier")).toBe(true);
  });

  it("flags materials at or below reorder point", () => {
    const alerts = getLowStockAlerts(materialParts);

    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.some((alert) => alert.material.stockOnHand === 3)).toBe(true);
    expect(alerts.every((alert) => alert.material.stockOnHand <= alert.material.reorderPoint)).toBe(true);
  });

  it("filters by brand, category, SKU, and compatible model", () => {
    expect(filterMaterials(materialParts, { brand: "YAMAHA" }).every((part) => part.brand === "YAMAHA")).toBe(true);
    expect(filterMaterials(materialParts, { category: "brake" }).every((part) => part.category === "brake")).toBe(true);
    expect(filterMaterials(materialParts, { search: "HFD-VES-CAB-021" })).toHaveLength(1);
    expect(filterMaterials(materialParts, { search: "Cygnus" }).length).toBeGreaterThan(0);
  });

  it("records a sale and reduces inventory immediately", () => {
    const material = materialParts.find((part) => part.id === "sym-jet-sl-front-brake-pad");
    expect(material?.stockOnHand).toBe(3);

    const result = recordMaterialSale(materialParts, materialMovements, {
      materialId: "sym-jet-sl-front-brake-pad",
      quantity: 2,
      serviceOrderId: "SO-TEST",
    }, new Date("2026-04-27T10:00:00+08:00"));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.materials.find((part) => part.id === "sym-jet-sl-front-brake-pad")?.stockOnHand).toBe(1);
      expect(result.movement.serviceOrderId).toBe("SO-TEST");
      expect(result.lowStockAlerts.some((alert) => alert.material.id === "sym-jet-sl-front-brake-pad")).toBe(true);
    }
  });

  it("builds a weekly sales and gross profit report", () => {
    const report = buildWeeklyMaterialReport(materialParts, materialMovements, new Date("2026-04-27T12:00:00+08:00"));

    expect(report.from).toBe("2026-04-21");
    expect(report.to).toBe("2026-04-27");
    expect(report.totalRevenueTwd).toBeGreaterThan(0);
    expect(report.totalGrossProfitTwd).toBeGreaterThan(0);
    expect(report.lowStockCount).toBeGreaterThan(0);
  });
});
