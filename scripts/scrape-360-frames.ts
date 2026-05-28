/**
 * Scrapes 360° frame sequences from official brand product pages.
 * Uses Playwright network interception to capture sequential image loads.
 *
 * Run: npx tsx scripts/scrape-360-frames.ts
 *
 * Output:
 *   - public/bikes/{id}/360/{n}.webp  (downloaded frames)
 *   - data/frames360-found.json       (discovered URL sequences)
 */

import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { newBikes } from "../src/lib/data.js";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const OUT_FILE = join(process.cwd(), "data", "frames360-found.json");

const ALREADY_HAVE_360 = new Set(
  newBikes.filter((b) => b.frames360?.length).map((b) => b.id),
);

const TARGETS = newBikes.filter(
  (b) => !ALREADY_HAVE_360.has(b.id) && b.officialPageUrl,
);

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "image/webp,image/png,image/*,*/*;q=0.9",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Given a list of image URLs captured during page interaction,
 * finds groups that look like sequential 360° frames.
 *
 * Rules:
 * - Same URL prefix (directory)
 * - Filenames differ only by a counter (0-9, 00-99, 000-999, etc.)
 * - At least 6 frames in sequence
 */
function findSequentialFrames(urls: string[]): string[][] {
  // Group by (prefix + extension), keyed without the counter part
  const groups = new Map<string, Map<number, string>>();

  for (const url of urls) {
    try {
      const u = new URL(url);
      const pathname = u.pathname;
      const filename = pathname.split("/").pop() ?? "";
      const dir = pathname.slice(0, pathname.lastIndexOf("/") + 1);

      // Match trailing number before extension: name123.jpg or name_123.webp
      const m = filename.match(/^(.*?)(\d+)(\.[a-zA-Z0-9]+)$/);
      if (!m) continue;

      const [, stem, numStr, ext] = m;
      const key = `${u.origin}${dir}${stem}__${ext}`;
      const num = parseInt(numStr, 10);

      if (!groups.has(key)) groups.set(key, new Map());
      groups.get(key)!.set(num, url);
    } catch {
      // skip invalid URLs
    }
  }

  const sequences: string[][] = [];
  for (const [, frameMap] of groups) {
    if (frameMap.size < 6) continue;
    const sorted = [...frameMap.entries()].sort(([a], [b]) => a - b);
    sequences.push(sorted.map(([, u]) => u));
  }

  return sequences;
}

async function scrapeFrames(page: Page, bike: (typeof newBikes)[0]): Promise<string[]> {
  const captured: string[] = [];

  page.on("request", (req) => {
    if (req.resourceType() === "image") {
      captured.push(req.url());
    }
  });

  console.log(`  → ${bike.officialPageUrl}`);

  try {
    await page.goto(bike.officialPageUrl!, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await sleep(2000);

    // Try to find and interact with 360 viewer elements
    const triggerSelectors = [
      '[class*="360"]',
      '[data-type="360"]',
      'button:has-text("360")',
      '[aria-label*="360"]',
      ".view360",
      ".spin",
      '[class*="rotate"]',
      '[class*="spin"]',
    ];

    for (const sel of triggerSelectors) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) {
          console.log(`    found trigger: ${sel}`);
          await el.click({ timeout: 3000 });
          await sleep(1500);
          break;
        }
      } catch { /* continue */ }
    }

    // Scroll to trigger lazy loads
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight / 2);
    });
    await sleep(1000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1000);

    // Simulate drag on any canvas or image viewer (common for 360 players)
    const viewerSelectors = [
      'canvas',
      '[class*="viewer"]',
      '[class*="360"]',
      '[class*="spin"]',
      '.swiper-wrapper',
      '.product-main-image',
    ];

    for (const sel of viewerSelectors) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) {
          const box = await el.boundingBox();
          if (box) {
            // Drag from center-left to center-right to trigger 360 load
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            await page.mouse.move(cx - 80, cy);
            await page.mouse.down();
            for (let dx = -80; dx <= 80; dx += 10) {
              await page.mouse.move(cx + dx, cy);
              await sleep(30);
            }
            await page.mouse.up();
            await sleep(1500);
            console.log(`    dragged: ${sel}`);
            break;
          }
        }
      } catch { /* continue */ }
    }

    // Wait for any additional async image loads
    await sleep(2000);

  } catch (e) {
    console.log(`    ERROR: ${e instanceof Error ? e.message : e}`);
  }

  const sequences = findSequentialFrames(captured);
  if (sequences.length === 0) {
    console.log(`    no 360 frames found (${captured.length} images captured)`);
    return [];
  }

  // Pick the longest sequence
  const best = sequences.sort((a, b) => b.length - a.length)[0];
  console.log(`    found sequence: ${best.length} frames`);
  console.log(`    sample: ${best[0]}`);
  return best;
}

async function downloadFrames(urls: string[], bikeId: string, referer: string) {
  const dir = join(PUBLIC_BIKES, bikeId, "360");
  mkdirSync(dir, { recursive: true });

  const results: string[] = [];

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const destPath = join(dir, `${i}.webp`);

    if (existsSync(destPath)) {
      results.push(`/bikes/${bikeId}/360/${i}.webp`);
      continue;
    }

    try {
      const res = await fetch(url, {
        headers: { ...HEADERS, Referer: referer },
      });
      if (!res.ok) {
        console.log(`    SKIP ${res.status} frame ${i}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      writeFileSync(destPath, buf);
      results.push(`/bikes/${bikeId}/360/${i}.webp`);
      process.stdout.write(".");
      await sleep(150);
    } catch (e) {
      console.log(`    ERR frame ${i}: ${e instanceof Error ? e.message : e}`);
    }
  }
  process.stdout.write("\n");
  return results;
}

async function main() {
  mkdirSync(join(process.cwd(), "data"), { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: HEADERS["User-Agent"],
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" },
  });

  const discovered: Record<string, string[]> = {};

  try {
    for (const bike of TARGETS) {
      const page = await ctx.newPage();
      console.log(`\n[${bike.id}] ${bike.brand} ${bike.model}`);

      const frameUrls = await scrapeFrames(page, bike);
      await page.close();

      if (frameUrls.length >= 6) {
        console.log(`  Downloading ${frameUrls.length} frames...`);
        const localPaths = await downloadFrames(frameUrls, bike.id, bike.officialPageUrl!);
        if (localPaths.length >= 6) {
          discovered[bike.id] = localPaths;
          console.log(`  ✓ saved ${localPaths.length} frames for ${bike.id}`);
        }
      }

      await sleep(1000);
    }
  } finally {
    await browser.close();
  }

  writeFileSync(OUT_FILE, JSON.stringify(discovered, null, 2));
  console.log(`\n✓ Done. Saved to ${OUT_FILE}`);
  console.log(`  Found 360 frames for: ${Object.keys(discovered).join(", ") || "(none)"}`);

  if (Object.keys(discovered).length > 0) {
    console.log("\nNext: update data.ts frames360 arrays with these paths:");
    console.log(JSON.stringify(discovered, null, 2));
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
