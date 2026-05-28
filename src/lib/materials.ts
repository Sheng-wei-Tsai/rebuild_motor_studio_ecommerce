import { materialMovements, materialParts } from "@/lib/materials-data";
import type {
  LowStockAlert,
  MaterialMovement,
  MaterialPart,
  MaterialSaleInput,
  WeeklyMaterialReport,
} from "@/types/materials";

const dayMs = 24 * 60 * 60 * 1000;

export function getLowStockAlerts(materials: MaterialPart[]): LowStockAlert[] {
  return materials
    .filter((material) => material.stockOnHand <= material.reorderPoint)
    .map((material) => ({
      material,
      shortage: Math.max(material.reorderPoint - material.stockOnHand, 0),
      suggestedOrderQuantity: material.reorderQuantity,
    }))
    .sort((a, b) => a.material.stockOnHand - b.material.stockOnHand);
}

export function filterMaterials(
  materials: MaterialPart[],
  query: { brand?: string; category?: string; search?: string },
): MaterialPart[] {
  const search = query.search?.trim().toLowerCase();

  return materials.filter((material) => {
    const brandMatches = !query.brand || query.brand === "ALL" || material.brand === query.brand;
    const categoryMatches = !query.category || query.category === "ALL" || material.category === query.category;
    const searchMatches = !search
      || material.nameCn.toLowerCase().includes(search)
      || material.nameEn.toLowerCase().includes(search)
      || material.sku.toLowerCase().includes(search)
      || material.oemPartNumber.toLowerCase().includes(search)
      || material.fitments.some((fitment) => fitment.model.toLowerCase().includes(search));
    return brandMatches && categoryMatches && searchMatches;
  });
}

export function recordMaterialSale(
  materials: MaterialPart[],
  movements: MaterialMovement[],
  input: MaterialSaleInput,
  now = new Date(),
) {
  const material = materials.find((item) => item.id === input.materialId);
  if (!material) {
    return { ok: false as const, error: "Material not found" };
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return { ok: false as const, error: "Quantity must be a positive integer" };
  }
  if (material.stockOnHand < input.quantity) {
    return { ok: false as const, error: "Not enough stock" };
  }

  const updatedMaterials = materials.map((item) => (
    item.id === input.materialId
      ? { ...item, stockOnHand: item.stockOnHand - input.quantity }
      : item
  ));
  const movement: MaterialMovement = {
    id: `mv-${now.getTime()}`,
    materialId: input.materialId,
    type: "sale",
    quantity: input.quantity,
    happenedAt: now.toISOString(),
    unitPriceTwd: input.unitPriceTwd ?? material.retailTwd,
    serviceOrderId: input.serviceOrderId,
    note: input.note,
  };

  return {
    ok: true as const,
    materials: updatedMaterials,
    movements: [...movements, movement],
    movement,
    lowStockAlerts: getLowStockAlerts(updatedMaterials),
  };
}

export function buildWeeklyMaterialReport(
  materials: MaterialPart[],
  movements: MaterialMovement[],
  anchorDate = new Date(),
): WeeklyMaterialReport {
  const toDate = new Date(anchorDate);
  const fromDate = new Date(anchorDate.getTime() - 6 * dayMs);
  fromDate.setUTCHours(0, 0, 0, 0);
  toDate.setUTCHours(23, 59, 59, 999);

  const rows = materials
    .map((material) => {
      const materialSales = movements.filter((movement) => {
        const happenedAt = new Date(movement.happenedAt);
        return movement.materialId === material.id
          && movement.type === "sale"
          && happenedAt >= fromDate
          && happenedAt <= toDate;
      });
      const soldQuantity = materialSales.reduce((sum, movement) => sum + movement.quantity, 0);
      const revenueTwd = materialSales.reduce((sum, movement) => sum + movement.quantity * movement.unitPriceTwd, 0);
      return {
        material,
        soldQuantity,
        revenueTwd,
        grossProfitTwd: revenueTwd - soldQuantity * material.costTwd,
        endingStock: material.stockOnHand,
        needsReorder: material.stockOnHand <= material.reorderPoint,
      };
    })
    .filter((row) => row.soldQuantity > 0 || row.needsReorder)
    .sort((a, b) => b.revenueTwd - a.revenueTwd);

  return {
    from: fromDate.toISOString().slice(0, 10),
    to: toDate.toISOString().slice(0, 10),
    rows,
    totalRevenueTwd: rows.reduce((sum, row) => sum + row.revenueTwd, 0),
    totalGrossProfitTwd: rows.reduce((sum, row) => sum + row.grossProfitTwd, 0),
    lowStockCount: rows.filter((row) => row.needsReorder).length,
  };
}

export function getMaterialSnapshot() {
  return {
    materials: materialParts,
    movements: materialMovements,
    lowStockAlerts: getLowStockAlerts(materialParts),
    weeklyReport: buildWeeklyMaterialReport(materialParts, materialMovements, new Date("2026-04-27T12:00:00+08:00")),
  };
}
