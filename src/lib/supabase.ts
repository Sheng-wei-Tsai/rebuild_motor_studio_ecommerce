import { createClient } from "@supabase/supabase-js";
import type {
  ImageLicenseStatus,
  MaterialBrand,
  MaterialCategory,
  MaterialMovement,
  MaterialPart,
  SourceStatus,
  VehicleFitment,
} from "@/types/materials";

// ---- DB row shapes (snake_case) ----

export type PartRow = {
  id: string;
  sku: string;
  brand: string;
  name_cn: string;
  name_en: string;
  category: string;
  oem_part_number: string;
  source_status: string;
  source_url: string | null;
  data_source_name: string | null;
  image: string;
  image_url: string | null;
  image_source_url: string | null;
  image_license_status: string | null;
  unit: string;
  cost_twd: number | null;
  retail_twd: number | null;
  stock_on_hand: number;
  reorder_point: number;
  reorder_quantity: number;
  supplier_name: string | null;
  supplier_lead_days: number | null;
  location: string | null;
};

export type FitmentRow = {
  id: number;
  material_id: string;
  brand: string;
  model: string;
  year_range: string | null;
  engine_cc: number | null;
  note: string | null;
};

export type MovementRow = {
  id: string;
  material_id: string;
  type: string;
  quantity: number;
  happened_at: string;
  unit_price_twd: number | null;
  service_order_id: string | null;
  note: string | null;
};

// ---- Row ↔ domain-type mappers ----

export function rowToPart(row: PartRow, fitments: FitmentRow[]): MaterialPart {
  return {
    id: row.id,
    sku: row.sku,
    brand: row.brand as MaterialBrand,
    nameCn: row.name_cn,
    nameEn: row.name_en,
    category: row.category as MaterialCategory,
    oemPartNumber: row.oem_part_number,
    sourceStatus: row.source_status as SourceStatus,
    sourceUrl: row.source_url ?? "",
    dataSourceName: row.data_source_name ?? undefined,
    image: row.image,
    imageUrl: row.image_url ?? undefined,
    imageSourceUrl: row.image_source_url ?? undefined,
    imageLicenseStatus: (row.image_license_status ?? undefined) as ImageLicenseStatus | undefined,
    unit: row.unit as MaterialPart["unit"],
    costTwd: row.cost_twd ?? 0,
    retailTwd: row.retail_twd ?? 0,
    stockOnHand: row.stock_on_hand,
    reorderPoint: row.reorder_point,
    reorderQuantity: row.reorder_quantity,
    supplierName: row.supplier_name ?? "",
    supplierLeadDays: row.supplier_lead_days ?? 0,
    location: row.location ?? "",
    fitments: fitments.map(
      (f): VehicleFitment => ({
        brand: f.brand as MaterialBrand,
        model: f.model,
        yearRange: f.year_range ?? "",
        engineCc: f.engine_cc ?? undefined,
        note: f.note ?? undefined,
      }),
    ),
  };
}

export function rowToMovement(row: MovementRow): MaterialMovement {
  return {
    id: row.id,
    materialId: row.material_id,
    type: row.type as MaterialMovement["type"],
    quantity: row.quantity,
    happenedAt: row.happened_at,
    unitPriceTwd: row.unit_price_twd ?? 0,
    serviceOrderId: row.service_order_id ?? undefined,
    note: row.note ?? undefined,
  };
}

export function partToInsertRows(part: MaterialPart): {
  partRow: Omit<PartRow, "id"> & { id: string };
  fitmentRows: Omit<FitmentRow, "id">[];
} {
  return {
    partRow: {
      id: part.id,
      sku: part.sku,
      brand: part.brand,
      name_cn: part.nameCn,
      name_en: part.nameEn,
      category: part.category,
      oem_part_number: part.oemPartNumber,
      source_status: part.sourceStatus,
      source_url: part.sourceUrl || null,
      data_source_name: part.dataSourceName ?? null,
      image: part.image,
      image_url: part.imageUrl ?? null,
      image_source_url: part.imageSourceUrl ?? null,
      image_license_status: part.imageLicenseStatus ?? null,
      unit: part.unit,
      cost_twd: part.costTwd,
      retail_twd: part.retailTwd,
      stock_on_hand: part.stockOnHand,
      reorder_point: part.reorderPoint,
      reorder_quantity: part.reorderQuantity,
      supplier_name: part.supplierName || null,
      supplier_lead_days: part.supplierLeadDays || null,
      location: part.location || null,
    },
    fitmentRows: part.fitments.map((f) => ({
      material_id: part.id,
      brand: f.brand,
      model: f.model,
      year_range: f.yearRange || null,
      engine_cc: f.engineCc ?? null,
      note: f.note ?? null,
    })),
  };
}

// ---- Supabase Database type (required for typed client) ----

type Database = {
  public: {
    Tables: {
      material_parts: {
        Row: PartRow & { created_at: string; updated_at: string };
        Insert: PartRow;
        Update: Partial<PartRow>;
        Relationships: [];
      };
      material_fitments: {
        Row: FitmentRow;
        Insert: Omit<FitmentRow, "id">;
        Update: Partial<Omit<FitmentRow, "id">>;
        Relationships: [];
      };
      material_movements: {
        Row: MovementRow;
        Insert: MovementRow;
        Update: Partial<MovementRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type DbClient = ReturnType<typeof createClient<Database>>;

// ---- Client singleton ----

let _client: DbClient | null = null;

export function getDb(): DbClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  _client ??= createClient<Database>(url, key);
  return _client;
}
