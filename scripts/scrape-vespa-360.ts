/**
 * Find and download 360° frame sequences for Vespa bikes.
 * Tries multiple sources per model in priority order until frames are found.
 *
 * Run: npx tsx scripts/scrape-vespa-360.ts
 *
 * Output:
 *   - public/bikes/{id}/360/{n}.webp  (downloaded frames)
 *   - data/frames360-found.json       (appended results)
 */

import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "fs";
import { join } from "path";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const OUT_FILE = join(process.cwd(), "data", "frames360-found.json");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Target {
  id: string;
  sources: { url: string; label: string }[];
}

const TARGETS: Target[] = [
  {
    id: "vespa-gts300-2025",
    sources: [
      { label: "bikedekho",   url: "https://www.bikedekho.com/360-view/vespa/gts-300/" },
      { label: "zigwheels",   url: "https://www.zigwheels.com/bikes/Vespa/gts-300/360-view" },
      { label: "autocar",     url: "https://www.autocarindia.com/bikes/vespa-gts-300/pictures/360view/" },
      { label: "bikewale",    url: "https://www.bikewale.com/vespa-scooters/gts-300/360-view/" },
      { label: "vespa-uk",    url: "https://www.vespa.com/uk_EN/models/gts/gts-300-hpe/" },
      { label: "vespa-us",    url: "https://www.vespausa.com/models/gts-super-300/" },
    ],
  },
  {
    id: "vespa-sprint-150",
    sources: [
      { label: "bikedekho",   url: "https://www.bikedekho.com/360-view/vespa/sprint-150/" },
      { label: "zigwheels",   url: "https://www.zigwheels.com/bikes/Vespa/sprint-150/360-view" },
      { label: "autocar",     url: "https://www.autocarindia.com/bikes/vespa-sprint-150/pictures/360view/" },
      { label: "bikewale",    url: "https://www.bikewale.com/vespa-scooters/sprint-150/360-view/" },
      { label: "vespa-uk",    url: "https://www.vespa.com/uk_EN/models/sprint/sprint-150/" },
    ],
  },
  {
    id: "vespa-primavera-150",
    sources: [
      { label: "bikedekho",   url: "https://www.bikedekho.com/360-view/vespa/primavera-150/" },
      { label: "zigwheels",   url: "https://www.zigwheels.com/bikes/Vespa/primavera-150/360-view" },
      { label: "autocar",     url: "https://www.autocarindia.com/bikes/vespa-primavera-150/pictures/360view/" },
      { label: "bikewale",    url: "https://www.bikewale.com/vespa-scooters/primavera-150/360-view/" },
      { label: "vespa-uk",    url: "https://www.vespa.com/uk_EN/models/primavera/primavera-150/" },
    ],
  },
  {
    id: "vespa-gts-supersport-300",
    sources: [
      { label: "bikedekho",   url: "https://www.bikedekho.com/360-view/vespa/gts-supersport-300/" },
      { label: "zigwheels",   url: "https://www.zigwheels.com/bikes/Vespa/gts-supersport-300/360-view" },
      { label: "autocar",     url: "https://www.autocarindia.com/bikes/vespa-gts-supersport-300/pictures/360view/" },
      { label: "bikewale",    url: "https://www.bikewale.com/vespa-scooters/gts-supersport-300/360-view/" },
      { label: "vespa-uk",    url: "https://www.vespa.com/uk_EN/models/gts/gts-supersport-300-hpe/" },
    ],
  },
];

function findSequentialFrames(urls: string[]): string[][] {
  const groups = new Map<string, Map<number, string>>();

  for (const url of urls) {
    try {
      const u = new URL(url);
      const clean = u.origin + u.pathname;
      const filename = clean.split("/").pop() ?? "";
      const dir = clean.slice(0, clean.lastIndexOf("/") + 1);
      const m = filename.match(/^(.*?)(\d+)(\.[a-zA-Z0-9]+)$/);
      if (!m) continue;
      const [, stem, numStr, ext] = m;
      const n = parseInt(numStr, 10);
      if (n > 400) continue;
      const key = `${dir}${stem}__${ext}`;
      if (!groups.has(key)) groups.set(key, new Map());
      groups.get(key)!.set(n, url);
    } catch { /* skip */ }
  }

  const seqs: string[][] = [];
  for (const [, frameMap] of groups) {
    if (frameMap.size < 6) continue;
    const sorted = [...frameMap.entries()].sort(([a], [b]) => a - b);
    seqs.push(sorted.map(([, u]) => u));
  }
  return seqs;
}

async function probeSource(page: Page, url: string): Promise<string[]> {
  const imgs: string[] = [];
  const seen = new Set<string>();

  page.on("response", (res) => {
    const u = res.url();
    const clean = u.replace(/\?.*$/, "");
    if (seen.has(clean)) return;
    seen.add(clean);
    if (res.request().resourceType() === "image" || /\.(jpg|webp|png)(\?|$)/i.test(u)) {
      imgs.push(u);
    }
  });

  try {
    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 40_000 });
    if (!resp || resp.status() >= 400) {
      console.log(`    HTTP ${resp?.status() ?? "err"}`);
      return [];
    }
    await sleep(2000);

    // Click any 360° trigger
    for (const sel of [
      '[class*="360"]', '[data-tab*="360"]', 'a[href*="360"]',
      'button:has-text("360")', '.view-360', '#tab-360',
      '[aria-label*="360"]', '.spin', '[class*="rotate"]',
    ]) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) {
          await el.click({ timeout: 2000 });
          await sleep(1500);
          console.log(`    clicked: ${sel}`);
          break;
        }
      } catch { /* skip */ }
    }

    // Scroll to trigger lazy loads
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await sleep(1500);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(1500);

    // Drag on viewer elements to trigger frame loads
    for (const sel of ["canvas", '[class*="viewer"]', '[class*="360"]', '[class*="spin"]', ".product-main-image"]) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) {
          const box = await el.boundingBox();
          if (box && box.width > 50) {
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            await page.mouse.move(cx - 100, cy);
            await page.mouse.down();
            for (let dx = -100; dx <= 100; dx += 10) {
              await page.mouse.move(cx + dx, cy);
              await sleep(20);
            }
            await page.mouse.up();
            await sleep(2000);
            console.log(`    dragged: ${sel}`);
            break;
          }
        }
      } catch { /* skip */ }
    }

    await sleep(1000);
  } catch (e) {
    console.log(`    ERR: ${e instanceof Error ? e.message.slice(0, 80) : e}`);
  }

  return imgs;
}

async function downloadFrames(frameUrls: string[], bikeId: string, referer: string): Promise<string[]> {
  const dir = join(PUBLIC_BIKES, bikeId, "360");
  mkdirSync(dir, { recursive: true });
  const saved: string[] = [];

  for (let i = 0; i < frameUrls.length; i++) {
    const dest = join(dir, `${i}.webp`);
    if (existsSync(dest)) {
      saved.push(`/bikes/${bikeId}/360/${i}.webp`);
      continue;
    }
    try {
      const res = await fetch(frameUrls[i], {
        headers: { "User-Agent": UA, Referer: referer, Accept: "image/*,*/*;q=0.8" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) { console.log(`    skip frame ${i}: ${res.status}`); continue; }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 5_000) { console.log(`    skip frame ${i}: too small`); continue; }
      writeFileSync(dest, buf);
      saved.push(`/bikes/${bikeId}/360/${i}.webp`);
      process.stdout.write(".");
      await sleep(100);
    } catch (e) {
      console.log(`    err frame ${i}: ${e instanceof Error ? e.message.slice(0, 60) : e}`);
    }
  }
  process.stdout.write("\n");
  return saved;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" },
    viewport: { width: 1440, height: 900 },
  });

  const results: Record<string, string[]> = {};

  for (const target of TARGETS) {
    console.log(`\n[${target.id}]`);
    let found = false;

    for (const { label, url } of target.sources) {
      console.log(`  trying ${label}: ${url}`);
      const page = await ctx.newPage();
      const imgs = await probeSource(page, url);
      await page.close();

      console.log(`  captured ${imgs.length} images`);
      const seqs = findSequentialFrames(imgs);

      if (seqs.length > 0) {
        const best = seqs.sort((a, b) => b.length - a.length)[0];
        console.log(`  SEQ found (${best.length} frames) via ${label}`);
        console.log(`  sample: ${best[0].slice(0, 100)}`);
        console.log(`  downloading...`);
        const saved = await downloadFrames(best, target.id, url);
        if (saved.length >= 6) {
          results[target.id] = saved;
          console.log(`  ✓ saved ${saved.length} frames`);
          found = true;
          break;
        }
      } else {
        // Show useful URLs for manual inspection
        const interesting = imgs.filter(u =>
          /\.(jpg|png|webp)/i.test(u) &&
          !/icon|logo|sprite|favicon|btn|arrow/i.test(u)
        );
        if (interesting.length) {
          console.log(`  no sequences — sample URLs:`);
          interesting.slice(0, 3).forEach(u => console.log(`    ${u.slice(0, 110)}`));
        }
      }
    }

    if (!found) console.log(`  ✗ no 360° frames found for ${target.id}`);
  }

  await browser.close();

  // Merge with existing frames360-found.json
  let existing: Record<string, string[]> = {};
  try {
    existing = JSON.parse(readFileSync(OUT_FILE, "utf8"));
  } catch { /* file may not exist yet */ }
  const merged = { ...existing, ...results };
  writeFileSync(OUT_FILE, JSON.stringify(merged, null, 2));

  // Summary
  const total = Object.keys(merged).length;
  const vespaFound = Object.keys(results);
  console.log("\n─────────────────────────────────────────────────");
  console.log(`Total bikes with 360° in frames360-found.json: ${total}`);
  console.log(`Vespa 360° found this run: ${vespaFound.length > 0 ? vespaFound.join(", ") : "(none)"}`);
  if (vespaFound.length > 0) {
    console.log("\nNext: update data.ts frames360 for these bikes:");
    for (const [id, paths] of Object.entries(results)) {
      console.log(`  ${id}: ${paths.length} frames → [0,1,...,${paths.length - 1}].map(i => \`/bikes/${id}/360/\${i}.webp\`)`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
