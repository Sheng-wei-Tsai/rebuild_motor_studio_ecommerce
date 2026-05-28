export type MaterialBrand =
  | "SYM"
  | "KYMCO"
  | "YAMAHA"
  | "HONDA"
  | "SUZUKI"
  | "VESPA"
  | "KOSO"
  | "MICHELIN_BELT"
  | "UNIVERSAL";

export type MaterialCategory =
  | "engine-oil"
  | "engine"
  | "filter"
  | "spark-plug"
  | "brake"
  | "transmission"
  | "battery"
  | "tire"
  | "electrical"
  | "cable"
  | "body"
  | "fastener";

export type SourceStatus = "verified-oem" | "verified-supplier" | "needs-verification" | "aftermarket-reference";
export type ImageLicenseStatus = "supplier-hosted-reference" | "permission-needed" | "owned";

export type VehicleFitment = {
  brand: MaterialBrand;
  model: string;
  yearRange: string;
  engineCc?: number;
  note?: string;
};

export type MaterialPart = {
  id: string;
  sku: string;
  brand: MaterialBrand;
  nameCn: string;
  nameEn: string;
  category: MaterialCategory;
  oemPartNumber: string;
  sourceStatus: SourceStatus;
  sourceUrl: string;
  image: string;
  imageUrl?: string;
  imageSourceUrl?: string;
  imageLicenseStatus?: ImageLicenseStatus;
  dataSourceName?: string;
  unit: "pcs" | "set" | "bottle" | "pair";
  costTwd: number;
  retailTwd: number;
  stockOnHand: number;
  reorderPoint: number;
  reorderQuantity: number;
  supplierName: string;
  supplierLeadDays: number;
  location: string;
  fitments: VehicleFitment[];
};

export type MaterialMovementType = "sale" | "purchase" | "adjustment" | "reservation";

export type MaterialMovement = {
  id: string;
  materialId: string;
  type: MaterialMovementType;
  quantity: number;
  happenedAt: string;
  unitPriceTwd: number;
  serviceOrderId?: string;
  note?: string;
};

export type MaterialSaleInput = {
  materialId: string;
  quantity: number;
  unitPriceTwd?: number;
  serviceOrderId?: string;
  note?: string;
};

export type LowStockAlert = {
  material: MaterialPart;
  shortage: number;
  suggestedOrderQuantity: number;
};

export type WeeklyMaterialReportRow = {
  material: MaterialPart;
  soldQuantity: number;
  revenueTwd: number;
  grossProfitTwd: number;
  endingStock: number;
  needsReorder: boolean;
};

export type WeeklyMaterialReport = {
  from: string;
  to: string;
  rows: WeeklyMaterialReportRow[];
  totalRevenueTwd: number;
  totalGrossProfitTwd: number;
  lowStockCount: number;
};
