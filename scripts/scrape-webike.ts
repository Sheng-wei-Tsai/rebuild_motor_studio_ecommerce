/**
 * Scrapes Taiwan OEM parts from exp.webike.tw for all 6 brands.
 * Output: data/parts-raw/{brand}.json
 *
 * Usage:
 *   npx tsx scripts/scrape-webike.ts
 *   npx tsx scripts/scrape-webike.ts --brand YAMAHA
 *
 * Requires browsers: npx playwright install chromium
 *
 * Note: CSS selectors below are educated guesses — inspect actual pages and
 * adjust SELECTORS constants if webike.tw changes their markup.
 */

import { chromium, type Page, type Locator } from "@playwright/test";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

const RATE_MS = 2000;
const BASE = "https://exp.webike.tw";
const OUT_DIR = join(process.cwd(), "data/parts-raw");

// Adjust these if the site changes layout
const SELECTORS = {
  productLink: "a[href*='/sd/t']",
  nextPage: 'a[rel="next"], a[aria-label*="next" i], a:text("下一頁"), a:text(">")',
  title: "h1.product-title, h1.item-name, h1, .product-name",
  titleEn: ".product-title-en, .item-name-en",
  price: ".price-twd, .selling-price, [class*='price']",
  image: ".product-image img, .item-image img, img.main-image",
  fitment: ".compatible-vehicle, .fitment, [class*='compatible']",
  specTable: "table tr, .spec-row",
};

const BRANDS: Record<string, { listingUrl: string }> = {
  YAMAHA: { listingUrl: `${BASE}/genuineparts/br/847` },
  HONDA:  { listingUrl: `${BASE}/genuineparts/br/300` },
  KYMCO:  { listingUrl: `${BASE}/genuineparts/br/256` },
  SYM:    { listingUrl: `${BASE}/genuineparts/br/275` },
  SUZUKI: { listingUrl: `${BASE}/genuineparts/br/54`  },
  VESPA:  { listingUrl: `${BASE}/genuineparts/br/168` },
};

type RawPart = {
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function collectProductUrls(page: Page, startUrl: string): Promise<string[]> {
  const found = new Set<string>();
  let currentUrl = startUrl;

  while (true) {
    await page.goto(currentUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await sleep(RATE_MS);

    const links = await page.locator(SELECTORS.productLink).all();
    for (const link of links) {
      const href = await link.getAttribute("href");
      if (href) found.add(href.startsWith("http") ? href : `${BASE}${href}`);
    }
    console.log(`  ${currentUrl} → ${links.length} links (total: ${found.size})`);

    const nextLocator = page.locator(SELECTORS.nextPage).first();
    const nextExists = await nextLocator.count() > 0;
    if (!nextExists) break;

    const nextHref = await nextLocator.getAttribute("href");
    if (!nextHref || nextHref === currentUrl) break;
    currentUrl = nextHref.startsWith("http") ? nextHref : `${BASE}${nextHref}`;
  }

  return Array.from(found);
}

async function textOf(loc: Locator): Promise<string> {
  const count = await loc.count();
  if (!count) return "";
  return (await loc.first().textContent() ?? "").trim();
}

async function scrapePart(page: Page, url: string, brand: string): Promise<RawPart | null> {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await sleep(RATE_MS);

    const nameCn = await textOf(page.locator(SELECTORS.title));
    const nameEn = await textOf(page.locator(SELECTORS.titleEn));

    // OEM part number from spec table — look for row labelled 品番/料號/Part No
    let oemPartNumber = "";
    const specRows = await page.locator(SELECTORS.specTable).all();
    for (const row of specRows) {
      const rowText = (await row.textContent() ?? "");
      if (/品番|型番|料號|Part\s*No/i.test(rowText)) {
        const cells = await row.locator("td, dd").all();
        if (cells.length >= 2) {
          oemPartNumber = (await cells[cells.length - 1].textContent() ?? "").trim();
          break;
        }
      }
    }

    const priceText = (await textOf(page.locator(SELECTORS.price))).replace(/[^\d]/g, "");
    const retailTwd = priceText ? parseInt(priceText, 10) : null;

    const imgLocator = page.locator(SELECTORS.image).first();
    const imageUrl = (await imgLocator.count()) > 0 ? await imgLocator.getAttribute("src") : null;

    const fitmentText = await textOf(page.locator(SELECTORS.fitment));

    if (!nameCn && !oemPartNumber) return null;

    return {
      oemPartNumber,
      nameCn,
      nameEn,
      brand,
      retailTwd,
      imageUrl,
      sourceUrl: url,
      fitmentText,
      scrapedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.error(`  ✗ ${url}: ${(err as Error).message}`);
    return null;
  }
}

async function scrapeBrand(brandKey: string): Promise<void> {
  const { listingUrl } = BRANDS[brandKey];
  console.log(`\n── ${brandKey}: ${listingUrl}`);

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    locale: "zh-TW",
  });
  const page = await ctx.newPage();
  const parts: RawPart[] = [];

  try {
    const urls = await collectProductUrls(page, listingUrl);
    console.log(`  ${urls.length} product pages`);

    for (let i = 0; i < urls.length; i++) {
      process.stdout.write(`  [${i + 1}/${urls.length}] `);
      const part = await scrapePart(page, urls[i], brandKey);
      if (part) {
        parts.push(part);
        process.stdout.write(`✓ ${part.nameCn}\n`);
      } else {
        process.stdout.write(`skip\n`);
      }
    }
  } finally {
    await browser.close();
  }

  const out = join(OUT_DIR, `${brandKey.toLowerCase()}.json`);
  writeFileSync(out, JSON.stringify(parts, null, 2), "utf-8");
  console.log(`  Saved ${parts.length} parts → ${out}`);
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });

  const argIdx = process.argv.indexOf("--brand");
  const brandArg = (
    process.argv.find((a) => a.startsWith("--brand="))?.split("=")[1] ??
    (argIdx !== -1 ? process.argv[argIdx + 1] : undefined)
  )?.toUpperCase();

  const targets = brandArg && BRANDS[brandArg] ? [brandArg] : Object.keys(BRANDS);

  for (const brand of targets) {
    await scrapeBrand(brand);
  }

  console.log("\nDone. Review data/parts-raw/ then run: npx tsx scripts/transform-to-schema.ts");
}

main().catch((e) => { console.error(e); process.exit(1); });
