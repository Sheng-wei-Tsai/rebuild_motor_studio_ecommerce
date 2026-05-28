/**
 * Walks the SYM official exploded-diagram catalog at bike-parts-sym.com
 * and extracts OEM part numbers by model / system.
 *
 * URL structure:
 *   /sym-motorcycle/{family}/{year}/{model-code}/{system}/{diagram-params}
 *
 * Output: data/parts-raw/sym-catalog.json
 *
 * Usage:
 *   npx tsx scripts/scrape-sym-catalog.ts
 *   npx tsx scripts/scrape-sym-catalog.ts --family scooter_125
 *
 * Note: CSS selectors are inferred from the URL structure. Verify against
 * live pages and adjust SELECTORS if needed.
 */

import { chromium, type Page } from "@playwright/test";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

const BASE = "https://www.bike-parts-sym.com";
const START = `${BASE}/sym-motorcycle`;
const OUT_DIR = join(process.cwd(), "data/parts-raw");
const OUT_FILE = join(OUT_DIR, "sym-catalog.json");
const RATE_MS = 1500;

// Selectors — inspect live pages if counts come up 0
const SELECTORS = {
  navLink: "a[href]",
  partTableRow: "table tr, .parts-list tr, .part-row",
  partCell: "td",
};

type SymPart = {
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function linksMatching(page: Page, url: string, test: (href: string) => boolean): Promise<string[]> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await sleep(RATE_MS);

  const anchors = await page.locator(SELECTORS.navLink).all();
  const results: string[] = [];
  for (const anchor of anchors) {
    const href = await anchor.getAttribute("href");
    if (!href) continue;
    const abs = href.startsWith("http") ? href : `${BASE}${href}`;
    if (test(abs)) results.push(abs);
  }
  return [...new Set(results)];
}

async function extractPartsFromDiagram(
  page: Page,
  url: string,
  meta: Omit<SymPart, "oemPartNumber" | "description" | "quantity" | "scrapedAt">,
): Promise<SymPart[]> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await sleep(RATE_MS);

  const rows = await page.locator(SELECTORS.partTableRow).all();
  const parts: SymPart[] = [];

  for (const row of rows) {
    const cells = await row.locator(SELECTORS.partCell).all();
    if (cells.length < 2) continue;

    const texts = await Promise.all(cells.map((c) => c.textContent()));
    const allText = texts.join(" ");

    // Part number pattern: alphanumeric with dashes, at least 6 chars
    const partNoMatch = allText.match(/[A-Z0-9]{2,}[-][A-Z0-9]{2,}[-][A-Z0-9]{2,}|[0-9]{5,}-[A-Z0-9]{3,}/);
    if (!partNoMatch) continue;

    const oemPartNumber = partNoMatch[0].trim();
    const description = (texts[texts.length - 2] ?? "").trim();
    const quantity = (texts[texts.length - 1] ?? "").trim();

    parts.push({ oemPartNumber, description, quantity, ...meta, scrapedAt: new Date().toISOString() });
  }

  return parts;
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  const argIdx = process.argv.indexOf("--family");
  const familyFilter =
    process.argv.find((a) => a.startsWith("--family="))?.split("=")[1] ??
    (argIdx !== -1 ? process.argv[argIdx + 1] : undefined);

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  });
  const page = await ctx.newPage();
  const allParts: SymPart[] = [];

  try {
    // Level 1 — model families
    const familyUrls = await linksMatching(
      page,
      START,
      (h) => h.startsWith(`${BASE}/sym-motorcycle/`) && h.split("/").length === 5,
    );
    const families = familyFilter
      ? familyUrls.filter((u) => u.includes(familyFilter))
      : familyUrls;

    console.log(`Families: ${families.length}${familyFilter ? ` (filter: ${familyFilter})` : ""}`);

    for (const familyUrl of families) {
      const modelFamily = familyUrl.split("/").at(-1) ?? "";
      console.log(`\n── ${modelFamily}`);

      // Level 2 — years
      const yearUrls = await linksMatching(
        page,
        familyUrl,
        (h) => h.startsWith(familyUrl + "/") && /\/\d{4}$/.test(h),
      );

      for (const yearUrl of yearUrls) {
        const modelYear = yearUrl.split("/").at(-1) ?? "";

        // Level 3 — models
        const modelUrls = await linksMatching(
          page,
          yearUrl,
          (h) => h.startsWith(yearUrl + "/") && !h.endsWith(modelYear),
        );

        for (const modelUrl of modelUrls) {
          const modelCode = modelUrl.split("/").at(-1) ?? "";
          process.stdout.write(`  ${modelFamily}/${modelYear}/${modelCode} `);

          // Level 4 — systems
          const systemUrls = await linksMatching(
            page,
            modelUrl,
            (h) => h.startsWith(modelUrl + "/"),
          );

          for (const systemUrl of systemUrls) {
            const system = (systemUrl.split("/").at(-1) ?? "").replace(/-/g, " ");

            // Level 5 — diagrams (may be direct or have sub-pages)
            const diagramUrls = await linksMatching(
              page,
              systemUrl,
              (h) => h.startsWith(systemUrl) && h !== systemUrl,
            );
            const diagrams = diagramUrls.length ? diagramUrls : [systemUrl];

            for (const diagUrl of diagrams) {
              const parts = await extractPartsFromDiagram(page, diagUrl, {
                brand: "SYM",
                modelFamily,
                modelYear,
                modelCode,
                system,
                diagramUrl: diagUrl,
              });
              allParts.push(...parts);
            }
          }
          process.stdout.write(`✓\n`);
        }
      }
    }
  } finally {
    await browser.close();
  }

  writeFileSync(OUT_FILE, JSON.stringify(allParts, null, 2), "utf-8");
  console.log(`\nSaved ${allParts.length} SYM parts → ${OUT_FILE}`);
  console.log("Next: npx tsx scripts/transform-to-schema.ts --brand SYM");
}

main().catch((e) => { console.error(e); process.exit(1); });
