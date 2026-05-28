/**
 * Scrapes SYM Taiwan product pages for main images and 360° frame sequences.
 * Uses Playwright network interception (Squarespace site — curl returns empty body).
 *
 * Run: npx tsx scripts/scrape-sym-images.ts
 *
 * Output:
 *   public/bikes/{id}/main.webp
 *   public/bikes/{id}/360/{n}.webp
 *   data/sym-scrape-results.json  ← paste into data.ts
 */

import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const OUT_FILE = join(process.cwd(), "data", "sym-scrape-results.json");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Bikes that need scraping — skip the two generic-URL entries until we have real URLs
const TARGETS: { id: string; url: string; hasMainImage?: boolean }[] = [
  { id: "sym-maxsym-tl-508",  url: "https://tw.sym-global.com/maxsymtl", hasMainImage: true },
  { id: "sym-duke-125",       url: "https://tw.sym-global.com/duke125" },
  { id: "sym-cruisym-278",    url: "https://tw.sym-global.com/new-cruisym" },
  { id: "sym-adxtg-399",      url: "https://tw.sym-global.com/adxtg" },
  { id: "sym-maxsym-gt-399",  url: "https://tw.sym-global.com/maxsym-gt" },
  { id: "sym-ttlbt-508",      url: "https://tw.sym-global.com/ttl" },
  { id: "sym-krnbt-125",      url: "https://tw.sym-global.com/krnbt" },
  { id: "sym-jet-sr-125",     url: "https://tw.sym-global.com/jet-sr" },
  { id: "sym-4mica-125",      url: "https://tw.sym-global.com/4mica125" },
  { id: "sym-clbcu-125",      url: "https://tw.sym-global.com/clbcu" },
  { id: "sym-duke-125-new",   url: "https://tw.sym-global.com/2022duke125" },
  { id: "sym-fiddle-125",     url: "https://tw.sym-global.com/fiddle125" },
  { id: "sym-z1-attila-125",  url: "https://tw.sym-global.com/z1-attila" },
  { id: "sym-legend-125",     url: "https://tw.sym-global.com/legend" },
  { id: "sym-wolf-125-new",   url: "https://tw.sym-global.com/wolf" },
  { id: "sym-fiddle-lt-115",  url: "https://tw.sym-global.com/fiddle-lt" },
  { id: "sym-e-woo",          url: "https://tw.sym-global.com/e-woo" },
  // Try guessed URLs for vivo / woo
  { id: "sym-vivo-125",       url: "https://tw.sym-global.com/vivo125" },
  { id: "sym-woo-115",        url: "https://tw.sym-global.com/woo115" },
];

function findSequentialFrames(urls: string[]): string[][] {
  const groups = new Map<string, Map<number, string>>();

  for (const url of urls) {
    try {
      const u = new URL(url);
      const pathname = u.pathname;
      const filename = pathname.split("/").pop() ?? "";
      const dir = pathname.slice(0, pathname.lastIndexOf("/") + 1);
      const m = filename.match(/^(.*?)(\d+)(\.[a-zA-Z0-9]+)$/);
      if (!m) continue;
      const [, stem, numStr, ext] = m;
      const key = `${u.origin}${dir}${stem}__${ext}`;
      const num = parseInt(numStr, 10);
      if (!groups.has(key)) groups.set(key, new Map());
      groups.get(key)!.set(num, url);
    } catch { /* skip */ }
  }

  const sequences: string[][] = [];
  for (const [, frameMap] of groups) {
    if (frameMap.size < 6) continue;
    const sorted = [...frameMap.entries()].sort(([a], [b]) => a - b);
    sequences.push(sorted.map(([, u]) => u));
  }
  return sequences;
}

async function downloadFile(
  url: string,
  dest: string,
  referer: string,
): Promise<boolean> {
  if (existsSync(dest)) return true;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Referer: referer, Accept: "image/*,*/*;q=0.8" },
    });
    if (!res.ok) {
      console.log(`    SKIP HTTP ${res.status}: ${url}`);
      return false;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) {
      console.log(`    SKIP too small (${buf.length}B): ${url}`);
      return false;
    }
    writeFileSync(dest, buf);
    return true;
  } catch (e) {
    console.log(`    ERR downloading ${url}: ${e instanceof Error ? e.message : e}`);
    return false;
  }
}

async function scrapeBike(page: Page, id: string, pageUrl: string, hasMainImage = false) {
  const captured: { url: string; size: number }[] = [];
  const seen = new Set<string>();

  const responseHandler = async (res: import("playwright").Response) => {
    if (res.request().resourceType() !== "image") return;
    const url = res.url();
    if (seen.has(url)) return;
    seen.add(url);

    const cl = parseInt(res.headers()["content-length"] ?? "0", 10);
    // Filter out tiny images (icons, favicons, logos)
    if (cl > 0 && cl < 5000) return;
    captured.push({ url, size: cl });
  };

  page.on("response", responseHandler);

  try {
    console.log(`  → ${pageUrl}`);
    const resp = await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 35_000 });
    if (!resp || resp.status() >= 400) {
      console.log(`  ✗ HTTP ${resp?.status() ?? "?"} — skipping`);
      page.off("response", responseHandler);
      return null;
    }

    await sleep(3000); // wait for Squarespace JS to hydrate

    // Scroll down to trigger lazy-load
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(1500);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await sleep(1000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1000);

    // Try clicking 360 triggers
    const triggerSelectors = [
      '[class*="360"]', '[data-type="360"]', 'button:has-text("360")',
      '[aria-label*="360"]', ".view360", ".spin",
      '[class*="rotate"]', '[class*="spin"]',
    ];
    for (const sel of triggerSelectors) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) {
          await el.click({ timeout: 2000 });
          await sleep(1500);
          console.log(`    clicked 360 trigger: ${sel}`);
          break;
        }
      } catch { /* continue */ }
    }

    // Simulate drag to trigger 360 rotation
    const viewerSelectors = [
      "canvas", '[class*="viewer"]', '[class*="360"]',
      '[class*="spin"]', ".swiper-wrapper", ".product-main-image",
      ".sqs-block-image", ".image-block",
    ];
    for (const sel of viewerSelectors) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) {
          const box = await el.boundingBox();
          if (box && box.width > 100) {
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            await page.mouse.move(cx - 100, cy);
            await page.mouse.down();
            for (let dx = -100; dx <= 100; dx += 15) {
              await page.mouse.move(cx + dx, cy);
              await sleep(25);
            }
            await page.mouse.up();
            await sleep(2000);
            console.log(`    dragged: ${sel}`);
            break;
          }
        }
      } catch { /* continue */ }
    }

    await sleep(2000);

  } catch (e) {
    console.log(`    ERROR: ${e instanceof Error ? e.message : e}`);
  }

  page.off("response", responseHandler);
  console.log(`    captured ${captured.length} images total`);

  // Log all captured URLs for debugging
  for (const { url, size } of captured) {
    const kb = size > 0 ? `${Math.round(size / 1024)}KB` : "?KB";
    console.log(`      [${kb}] ${url.slice(0, 100)}`);
  }

  const allUrls = captured.map((c) => c.url);
  const sequences = findSequentialFrames(allUrls);

  // Build set of frame URLs to exclude from main image search
  const frameUrlSet = new Set(sequences.flat());

  // Main image: largest captured image not in a 360 sequence
  const nonFrameImages = captured
    .filter((c) => !frameUrlSet.has(c.url))
    .filter((c) => !c.url.includes("logo") && !c.url.includes("icon") && !c.url.includes("favicon"))
    .sort((a, b) => b.size - a.size);

  const mainCandidate = nonFrameImages[0] ?? null;
  const best360 = sequences.sort((a, b) => b.length - a.length)[0] ?? null;

  console.log(`    360 sequences: ${sequences.length}, best: ${best360?.length ?? 0} frames`);
  if (mainCandidate) {
    console.log(`    main image candidate: ${mainCandidate.size}B → ${mainCandidate.url.slice(0, 80)}`);
  }

  const dir = join(PUBLIC_BIKES, id);
  mkdirSync(dir, { recursive: true });

  let savedMain: string | null = null;
  let savedFrames: string[] | null = null;

  // Download main image
  if (!hasMainImage && mainCandidate) {
    const mainDest = join(dir, "main.webp");
    const ok = await downloadFile(mainCandidate.url, mainDest, pageUrl);
    if (ok) {
      savedMain = `/bikes/${id}/main.webp`;
      console.log(`    ✓ main image saved`);
    }
  } else if (hasMainImage) {
    savedMain = `/bikes/${id}/main.webp`;
  }

  // Download 360 frames
  if (best360 && best360.length >= 6) {
    const framesDir = join(dir, "360");
    mkdirSync(framesDir, { recursive: true });
    const paths: string[] = [];
    process.stdout.write(`    downloading ${best360.length} frames `);
    for (let i = 0; i < best360.length; i++) {
      const dest = join(framesDir, `${i}.webp`);
      const ok = await downloadFile(best360[i], dest, pageUrl);
      if (ok) {
        paths.push(`/bikes/${id}/360/${i}.webp`);
        process.stdout.write(".");
      } else {
        process.stdout.write("x");
      }
      await sleep(100);
    }
    process.stdout.write("\n");
    if (paths.length >= 6) {
      savedFrames = paths;
      console.log(`    ✓ saved ${paths.length} frames`);
    }
  }

  return { imageUrl: savedMain, frames360: savedFrames };
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" },
    viewport: { width: 1280, height: 900 },
  });

  const results: Record<string, { imageUrl: string | null; frames360: string[] | null }> = {};

  for (const target of TARGETS) {
    console.log(`\n[${target.id}]`);
    const page = await ctx.newPage();
    try {
      const res = await scrapeBike(page, target.id, target.url, target.hasMainImage);
      if (res) {
        results[target.id] = res;
        console.log(`  → imageUrl: ${res.imageUrl ?? "null"}, frames360: ${res.frames360?.length ?? 0} frames`);
      }
    } finally {
      await page.close();
    }
    await sleep(1500);
  }

  await browser.close();

  writeFileSync(OUT_FILE, JSON.stringify(results, null, 2));
  console.log(`\n✓ Done. Results saved to ${OUT_FILE}`);
  console.log("\nPaste into data.ts (imageUrl + frames360 per bike):");
  console.log(JSON.stringify(results, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
