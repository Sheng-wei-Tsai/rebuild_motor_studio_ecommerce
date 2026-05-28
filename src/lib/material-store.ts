import { getDb, rowToPart, rowToMovement, type FitmentRow, type DbClient } from "@/lib/supabase";
import { materialMovements, materialParts } from "@/lib/materials-data";
import { buildWeeklyMaterialReport, getLowStockAlerts, recordMaterialSale } from "@/lib/materials";
import type { MaterialMovement, MaterialPart, MaterialSaleInput } from "@/types/materials";

// ---- In-memory fallback (used when SUPABASE_URL is not set) ----

type MemoryStore = { materials: MaterialPart[]; movements: MaterialMovement[] };

const g = globalThis as typeof globalThis & { __haofadaMaterialStore?: MemoryStore };

function getMemoryStore(): MemoryStore {
  g.__haofadaMaterialStore ??= {
    materials: materialParts.map((p) => ({ ...p, fitments: p.fitments.map((f) => ({ ...f })) })),
    movements: materialMovements.map((m) => ({ ...m })),
  };
  return g.__haofadaMaterialStore;
}

// ---- Supabase helpers ----

function buildFitmentMap(fitmentRows: FitmentRow[]): Map<string, FitmentRow[]> {
  const map = new Map<string, FitmentRow[]>();
  for (const f of fitmentRows) {
    const list = map.get(f.material_id) ?? [];
    list.push(f);
    map.set(f.material_id, list);
  }
  return map;
}

async function fetchFromDb(db: DbClient): Promise<{ materials: MaterialPart[]; movements: MaterialMovement[] }> {
  const [{ data: partRows }, { data: fitmentRows }, { data: movementRows }] = await Promise.all([
    db.from("material_parts").select("*").order("sku"),
    db.from("material_fitments").select("*"),
    db.from("material_movements").select("*").order("happened_at"),
  ]);

  const fitmentsByPartId = buildFitmentMap(fitmentRows ?? []);

  return {
    materials: (partRows ?? []).map((row) => rowToPart(row, fitmentsByPartId.get(row.id) ?? [])),
    movements: (movementRows ?? []).map(rowToMovement),
  };
}

async function fetchPartsFromDb(db: DbClient): Promise<MaterialPart[]> {
  const [{ data: partRows }, { data: fitmentRows }] = await Promise.all([
    db.from("material_parts").select("*").order("sku"),
    db.from("material_fitments").select("*"),
  ]);

  const fitmentsByPartId = buildFitmentMap(fitmentRows ?? []);
  return (partRows ?? []).map((row) => rowToPart(row, fitmentsByPartId.get(row.id) ?? []));
}

// ---- Public API (always async) ----

export async function getMaterialAdminSnapshot(anchorDate = new Date()) {
  const db = getDb();
  const { materials, movements } = db ? await fetchFromDb(db) : getMemoryStore();

  return {
    materials,
    movements,
    lowStockAlerts: getLowStockAlerts(materials),
    weeklyReport: buildWeeklyMaterialReport(materials, movements, anchorDate),
  };
}

export async function recordMaterialSaleInStore(input: MaterialSaleInput, now = new Date()) {
  const db = getDb();

  if (!db) {
    const store = getMemoryStore();
    const result = recordMaterialSale(store.materials, store.movements, input, now);
    if (result.ok) {
      store.materials = result.materials;
      store.movements = result.movements;
    }
    return result;
  }

  // Validate against current DB state
  const { data: partRow } = await db
    .from("material_parts")
    .select("id, stock_on_hand, retail_twd")
    .eq("id", input.materialId)
    .single();

  if (!partRow) return { ok: false as const, error: "Material not found" };
  if (!Number.isInteger(input.quantity) || input.quantity <= 0)
    return { ok: false as const, error: "Quantity must be a positive integer" };
  if (partRow.stock_on_hand < input.quantity)
    return { ok: false as const, error: "Not enough stock" };

  const movement: MaterialMovement = {
    id: `mv-${now.getTime()}`,
    materialId: input.materialId,
    type: "sale",
    quantity: input.quantity,
    happenedAt: now.toISOString(),
    unitPriceTwd: input.unitPriceTwd ?? partRow.retail_twd ?? 0,
    serviceOrderId: input.serviceOrderId,
    note: input.note,
  };

  await Promise.all([
    db.from("material_movements").insert({
      id: movement.id,
      material_id: movement.materialId,
      type: movement.type,
      quantity: movement.quantity,
      happened_at: movement.happenedAt,
      unit_price_twd: movement.unitPriceTwd,
      service_order_id: movement.serviceOrderId ?? null,
      note: movement.note ?? null,
    }),
    db
      .from("material_parts")
      .update({ stock_on_hand: partRow.stock_on_hand - input.quantity })
      .eq("id", input.materialId),
  ]);

  const materials = await fetchPartsFromDb(db);

  return {
    ok: true as const,
    materials,
    movements: [] as MaterialMovement[],
    movement,
    lowStockAlerts: getLowStockAlerts(materials),
  };
}
