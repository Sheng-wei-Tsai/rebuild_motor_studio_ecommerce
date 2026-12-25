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

  // Dealer and aftermarket pages are not accepted as part sources (docs/hfd-stock.md).
  if (!raw.every((item) => item && typeof item === "object" && "modelFamily" in item)) {
    throw new Error(`${filePath}: only the SYM catalog format is accepted`);
  }
  return raw.map((item: SymCatalogRaw, i: number) => transformSymCatalog(item, i + 1));
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  if (!existsSync(RAW_DIR)) {
    console.error(`data/parts-raw/ not found. Run scrape-sym-catalog.ts first.`);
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
