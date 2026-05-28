/**
 * Transforms raw scraped JSON from data/parts-raw/ into the MaterialPart
 * schema used by the app. Outputs to data/parts-normalized/{brand}.json.
 *
 * After running, open the output files and:
 *   1. Set oemPartNumber for any rows still showing "UNVERIFIED"
 *   2. Set sourceStatus: "verified-oem" once cross-checked against official catalog
 *   3. Fill in costTwd (actual wholesale price — scraped retail is not cost)
 *
 * Usage:
 *   npx tsx scripts/transform-to-schema.ts
 *   npx tsx scripts/transform-to-schema.ts --brand YAMAHA
 */

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { createHash } from "crypto";

const RAW_DIR = join(process.cwd(), "data/parts-raw");
const OUT_DIR = join(process.cwd(), "data/parts-normalized");

// ---- Category inference from part name ----

const CATEGORY_PATTERNS: Array<[RegExp, string]> = [
  [/皮帶|belt/i, "transmission"],
  [/煞車|brake|制動/i, "brake"],
  [/機油濾|油濾|oil filter/i, "filter"],
  [/空氣濾|air filter|air cleaner/i, "filter"],
  [/火星塞|spark plug/i, "spark-plug"],
  [/電瓶|battery/i, "battery"],
  [/輪胎|tire|tyre/i, "tire"],
  [/機油|engine oil/i, "engine-oil"],
  [/離合|clutch|油門線|throttle cable|排檔線|gear cable/i, "cable"],
  [/繼電|relay|CDI|整流|rectifier|啟動|starter/i, "electrical"],
  [/活塞|piston|曲軸|crankshaft|凸輪|camshaft|鏈條|chain/i, "engine"],
  [/外殼|fairing|車殼|body|護蓋|cover/i, "body"],
  [/螺絲|bolt|螺帽|nut|墊片|washer/i, "fastener"],
];

function inferCategory(name: string): string {
  for (const [pattern, category] of CATEGORY_PATTERNS) {
    if (pattern.test(name)) return category;
  }
  return "engine";
}

// ---- SKU generation ----

const BRAND_CODES: Record<string, string> = {
  SYM: "SYM",
  KYMCO: "KYM",
  YAMAHA: "YAM",
  HONDA: "HON",
  SUZUKI: "SUZ",
  VESPA: "VES",
  KOSO: "KOS",
};

const CATEGORY_CODES: Record<string, string> = {
  "engine-oil": "OIL",
  engine: "ENG",
  filter: "FIL",
  "spark-plug": "SPK",
  brake: "BRK",
  transmission: "CVT",
  battery: "BAT",
  tire: "TIR",
  electrical: "ELC",
  cable: "CAB",
  body: "BOD",
  fastener: "FST",
};

function generateId(brand: string, oemPartNumber: string, name: string): string {
  const input = `${brand}-${oemPartNumber}-${name}`.toLowerCase().replace(/\s+/g, "-");
  return createHash("md5").update(input).digest("hex").slice(0, 8);
}

// ---- Fitment extraction from free-text ----

function parseFitmentText(
  text: string,
  brand: string,
): Array<{ brand: string; model: string; yearRange: string }> {
  if (!text.trim()) return [{ brand, model: "需查車架號確認", yearRange: "通用" }];

  // Try to extract model names from compatibility text
  // Common patterns in Webike: "YAMAHA 勁戰七代 (2022-2024)"
  const modelMatches = text.match(/[A-Z一-龥][A-Z一-龥\s\d\-\/\.]+/g) ?? [];
  if (!modelMatches.length) {
    return [{ brand, model: text.slice(0, 60), yearRange: "需查車架號確認" }];
  }

  return modelMatches.slice(0, 3).map((m) => ({
    brand,
    model: m.trim(),
    yearRange: "需查車架號確認",
  }));
}

// ---- Webike raw → normalized ----

type WebikeRaw = {
  oemPartNumber: string;
  nameCn: string;
  nameEn: string;
  brand: string;
  retailTwd: number | null;
  imageUrl: string | null;
  sourceUrl: string;
  fitmentText: string;
  scrapedAt: string;
};

type SymCatalogRaw = {
  oemPartNumber: string;
  description: string;
  quantity: string;
  brand: "SYM";
  modelFamily: string;
  modelYear: string;
  modelCode: string;
  system: string;
  diagramUrl: string;
  scrapedAt: string;
};

type NormalizedPart = {
  id: string;
  sku: string;
  brand: string;
  nameCn: string;
  nameEn: string;
  category: string;
  oemPartNumber: string;
  sourceStatus: string;
  sourceUrl: string;
  dataSourceName: string;
  image: string;
  imageUrl: string | null;
  imageSourceUrl: string | null;
  imageLicenseStatus: string | null;
  unit: string;
  costTwd: null;
  retailTwd: number | null;
  stockOnHand: number;
  reorderPoint: number;
  reorderQuantity: number;
  supplierName: string;
  supplierLeadDays: number;
  location: string;
  fitments: Array<{ brand: string; model: string; yearRange: string }>;
  _needsReview: string[];
};

function transformWebike(raw: WebikeRaw, skuSeq: number): NormalizedPart {
  const category = inferCategory(raw.nameCn + " " + raw.nameEn);
  const brandCode = BRAND_CODES[raw.brand] ?? raw.brand.slice(0, 3).toUpperCase();
  const catCode = CATEGORY_CODES[category] ?? "GEN";
  const id = generateId(raw.brand, raw.oemPartNumber || raw.nameCn, raw.nameCn);
  const needsReview: string[] = [];

  if (!raw.oemPartNumber) needsReview.push("oemPartNumber missing — check catalog");
  if (!raw.retailTwd) needsReview.push("retailTwd missing — check page");
  if (!raw.fitmentText) needsReview.push("fitmentText empty — verify compatibility");

  return {
    id,
    sku: `HFD-${brandCode}-${catCode}-${String(skuSeq).padStart(3, "0")}`,
    brand: raw.brand,
    nameCn: raw.nameCn,
    nameEn: raw.nameEn,
    category,
    oemPartNumber: raw.oemPartNumber || "待確認原廠料號",
    sourceStatus: raw.oemPartNumber ? "needs-verification" : "needs-verification",
    sourceUrl: raw.sourceUrl,
    dataSourceName: "Webike 台灣摩托百貨",
    image: category,
    imageUrl: raw.imageUrl,
    imageSourceUrl: raw.imageUrl ? raw.sourceUrl : null,
    imageLicenseStatus: raw.imageUrl ? "supplier-hosted-reference" : null,
    unit: "pcs",
    costTwd: null,
    retailTwd: raw.retailTwd,
    stockOnHand: 0,
    reorderPoint: 2,
    reorderQuantity: 6,
    supplierName: `${raw.brand} 原廠零件商`,
    supplierLeadDays: 4,
    location: "",
    fitments: parseFitmentText(raw.fitmentText, raw.brand),
    _needsReview: needsReview,
  };
}

function transformSymCatalog(raw: SymCatalogRaw, skuSeq: number): NormalizedPart {
  const category = inferCategory(raw.system + " " + raw.description);
  const catCode = CATEGORY_CODES[category] ?? "GEN";
  const modelLabel = `${raw.modelCode.replace(/_/g, " ")} ${raw.modelYear}`;

  return {
    id: generateId("SYM", raw.oemPartNumber, raw.description),
    sku: `HFD-SYM-${catCode}-${String(skuSeq).padStart(3, "0")}`,
    brand: "SYM",
    nameCn: raw.description,
    nameEn: raw.description,
    category,
    oemPartNumber: raw.oemPartNumber,
    sourceStatus: "verified-oem",
    sourceUrl: raw.diagramUrl,
    dataSourceName: "bike-parts-sym.com 官方目錄",
    image: category,
    imageUrl: null,
    imageSourceUrl: null,
    imageLicenseStatus: null,
    unit: "pcs",
    costTwd: null,
    retailTwd: null,
    stockOnHand: 0,
    reorderPoint: 2,
    reorderQuantity: 6,
    supplierName: "SYM 原廠零件商",
    supplierLeadDays: 3,
    location: "",
    fitments: [{ brand: "SYM", model: modelLabel, yearRange: raw.modelYear }],
    _needsReview: [],
  };
}

function transformFile(filePath: string): NormalizedPart[] {
  const raw = JSON.parse(readFileSync(filePath, "utf-8"));
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const first = raw[0] as Record<string, unknown>;
  const isSymCatalog = "modelFamily" in first;

  return raw.map((item: unknown, i: number) =>
    isSymCatalog
      ? transformSymCatalog(item as SymCatalogRaw, i + 1)
      : transformWebike(item as WebikeRaw, i + 1),
  );
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  if (!existsSync(RAW_DIR)) {
    console.error(`data/parts-raw/ not found. Run scrape-webike.ts or scrape-sym-catalog.ts first.`);
    process.exit(1);
  }

  const brandFilter = process.argv.find((a) => a.startsWith("--brand="))?.split("=")[1]
    ?? process.argv[process.argv.indexOf("--brand") + 1];

  const files = readdirSync(RAW_DIR)
    .filter((f) => f.endsWith(".json"))
    .filter((f) => !brandFilter || f.toLowerCase().includes(brandFilter.toLowerCase()));

  if (files.length === 0) {
    console.error("No JSON files found in data/parts-raw/");
    process.exit(1);
  }

  let total = 0;
  for (const file of files) {
    const parts = transformFile(join(RAW_DIR, file));
    const outFile = join(OUT_DIR, file);
    writeFileSync(outFile, JSON.stringify(parts, null, 2), "utf-8");
    console.log(`${file} → ${parts.length} parts (${parts.filter((p) => p._needsReview.length).length} need review)`);
    total += parts.length;
  }

  console.log(`\nTotal: ${total} parts written to data/parts-normalized/`);
  console.log("Next steps:");
  console.log("  1. Open each JSON file and fill in missing costTwd (actual wholesale price)");
  console.log("  2. Verify oemPartNumber against official brand catalog");
  console.log("  3. Set sourceStatus: 'verified-oem' for confirmed part numbers");
  console.log("  4. Run: npx tsx scripts/seed-supabase.ts");
}

main();
