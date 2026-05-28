/**
 * Discovery probe: visit BikeDekho/BikeWale/ZigWheels Vespa pages with Playwright,
 * capture ALL CDN image URLs, and find 360° frame sequences.
 * Run: npx tsx scripts/probe-vespa-cdn.ts
 */
import { chromium } from "playwright";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const PROBES = [
  // BikeDekho — try many slug variants
  { label: "bikedekho-gts300-a",     url: "https://www.bikedekho.com/360-view/vespa/gts-300/" },
  { label: "bikedekho-gts300-b",     url: "https://www.bikedekho.com/360-view/vespa/vespa-gts-300/" },
  { label: "bikedekho-gts300-c",     url: "https://www.bikedekho.com/360-view/vespa/gts-300-hpe/" },
  { label: "bikedekho-gts300-d",     url: "https://www.bikedekho.com/vespa/gts-300/360-view/" },
  { label: "bikedekho-gts300-e",     url: "https://www.bikedekho.com/vespa/gts-300-hpe/360-view/" },
  { label: "bikedekho-sprint-a",     url: "https://www.bikedekho.com/360-view/vespa/sprint-150/" },
  { label: "bikedekho-sprint-b",     url: "https://www.bikedekho.com/360-view/vespa/vespa-sprint-150/" },
  { label: "bikedekho-sprint-c",     url: "https://www.bikedekho.com/vespa/sprint-150/360-view/" },
  // BikeWale
  { label: "bikewale-gts300-a",      url: "https://www.bikewale.com/vespa-bikes/gts-300/360-view/" },
  { label: "bikewale-gts300-b",      url: "https://www.bikewale.com/vespa-scooters/gts-300/360-view/" },
  { label: "bikewale-gts300-c",      url: "https://www.bikewale.com/vespa-bikes/gts300-hpe/360-view/" },
  { label: "bikewale-sprint-a",      url: "https://www.bikewale.com/vespa-bikes/sprint-150/360-view/" },
  { label: "bikewale-sprint-b",      url: "https://www.bikewale.com/vespa-scooters/sprint-150/360-view/" },
  // ZigWheels
  { label: "zigwheels-gts300-a",     url: "https://www.zigwheels.com/bikes/Vespa/vespa-gts-300/360-view" },
  { label: "zigwheels-gts300-b",     url: "https://www.zigwheels.com/bikes/Vespa/GTS-300/360-view" },
  { label: "zigwheels-sprint-a",     url: "https://www.zigwheels.com/bikes/Vespa/sprint-150/360-view" },
  // AutocarIndia
  { label: "autocar-gts300",         url: "https://www.autocarindia.com/bikes/vespa-gts-300/pictures/360view/" },
  { label: "autocar-sprint",         url: "https://www.autocarindia.com/bikes/vespa-sprint-150/pictures/360view/" },
];

function detectSequences(urls: string[]): { base: string; frames: number[] }[] {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const clean = url.replace(/\?.*$/, "");
    const m = clean.match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue;
    const n = parseInt(m[2], 10);
    if (n > 400) continue;
    if (!groups.has(m[1])) groups.set(m[1], new Set());
    groups.get(m[1])!.add(n);
  }
  return [...groups.entries()]
    .filter(([, ns]) => ns.size >= 4)
    .map(([base, ns]) => ({ base, frames: [...ns].sort((a, b) => a - b) }));
}

async function probe(label: string, url: string, browser: import("playwright").Browser) {
  const imgs: string[] = [];
  const seen = new Set<string>();
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  page.on("response", (res) => {
    const u = res.url();
    const clean = u.replace(/\?.*$/, "");
    if (seen.has(clean)) return;
    seen.add(clean);
    const isImg = res.request().resourceType() === "image" || /\.(jpg|webp|png|jpeg)(\?|$)/i.test(u);
    if (isImg) imgs.push(u);
  });

  try {
    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    const status = resp?.status() ?? 0;
    if (status >= 400) {
      console.log(`  ${label}: HTTP ${status}`);
      await page.close(); await ctx.close();
      return;
    }

    await sleep(2000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await sleep(1000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(1500);

    // Try clicking 360 triggers
    for (const sel of ['[class*="360"]', 'button:has-text("360")', '.view-360', '[data-tab*="360"]', 'canvas']) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) { await el.click({ timeout: 1500 }); await sleep(1500); break; }
      } catch { /* skip */ }
    }

    // Drag canvas to trigger frame loads
    for (const sel of ["canvas", '[class*="viewer"]', '[class*="360"]', '[class*="spin"]']) {
      try {
        const el = page.locator(sel).first();
        if (await el.count() > 0) {
          const box = await el.boundingBox();
          if (box && box.width > 50) {
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            for (let pass = 0; pass < 5; pass++) {
              await page.mouse.move(cx - 150, cy);
              await page.mouse.down();
              for (let dx = -150; dx <= 150; dx += 6) {
                await page.mouse.move(cx + dx, cy);
                await sleep(50);
              }
              await page.mouse.up();
              await sleep(1500);
            }
            break;
          }
        }
      } catch { /* skip */ }
    }
    await sleep(2000);

    const seqs = detectSequences(imgs);
    const interesting = imgs.filter(u => /\.(jpg|png|webp)/i.test(u) && !/icon|logo|sprite|favicon|avatar|banner/i.test(u));
    const cdnDomains = [...new Set(interesting.map(u => { try { return new URL(u).hostname; } catch { return "?"; } }))];

    console.log(`  ${label}: ${status} | ${imgs.length} imgs | CDN: ${cdnDomains.slice(0, 4).join(", ")}`);
    if (seqs.length > 0) {
      for (const { base, frames } of seqs) {
        console.log(`    *** SEQ (${frames.length}f): ${base}`);
        console.log(`        frames: [${frames.join(",")}]`);
        console.log(`        sample: ${base}${frames[0]}.jpg`);
      }
    } else if (interesting.length > 0) {
      // Print sample CDN URLs to understand the pattern
      interesting.slice(0, 4).forEach(u => console.log(`    ${u.slice(0, 120)}`));
    }

  } catch (e) {
    console.log(`  ${label}: ERR ${e instanceof Error ? e.message.slice(0, 80) : e}`);
  }

  await page.close();
  await ctx.close();
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  for (const { label, url } of PROBES) {
    await probe(label, url, browser);
  }
  await browser.close();
  console.log("\nDone.");
}

main().catch(e => { console.error(e); process.exit(1); });
