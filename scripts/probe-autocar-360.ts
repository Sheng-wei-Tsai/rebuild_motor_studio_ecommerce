/**
 * Visit Autocar India 360° pages with Playwright to capture frame image URLs
 * for Honda and Vespa bikes.
 */
import { chromium, type Page, type Response } from "playwright";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TARGETS = [
  { id: "honda-adv350",             slug: "honda-adv-350",           site: "autocar" },
  { id: "honda-cb300r",             slug: "honda-cb-300r",           site: "autocar" },
  { id: "vespa-gts300-2025",        slug: "vespa-gts-300",           site: "autocar" },
  { id: "vespa-sprint-150",         slug: "vespa-sprint-150",        site: "autocar" },
  { id: "vespa-primavera-150",      slug: "vespa-primavera-150",     site: "autocar" },
  { id: "vespa-gts-supersport-300", slug: "vespa-gts-supersport-300", site: "autocar" },
  // Also try CarAndBike
  { id: "honda-pcx-125",     slug: "honda-pcx-125",   site: "carandbike" },
  { id: "honda-forza350",    slug: "honda-forza-350", site: "carandbike" },
  { id: "honda-click125",    slug: "honda-click-125", site: "carandbike" },
  { id: "suzuki-gsx-s150",   slug: "suzuki-gixxer-250", site: "autocar" },
  { id: "suzuki-gsx-r150",   slug: "suzuki-gixxer-sf-250", site: "autocar" },
  { id: "yamaha-jog-125",    slug: "yamaha-jog",       site: "autocar" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue;
    const base = m[1]; const n = parseInt(m[2], 10);
    if (n > 500) continue;
    if (!groups.has(base)) groups.set(base, new Set());
    groups.get(base)!.add(n);
  }
  const out = new Map<string, number[]>();
  for (const [base, nums] of groups) {
    const sorted = [...nums].sort((a, b) => a - b);
    if (sorted.length >= 4) out.set(base, sorted);
  }
  return out;
}

async function visitAndCapture(page: Page, url: string): Promise<string[]> {
  const captured: string[] = [];
  const seen = new Set<string>();

  page.on("response", (res: Response) => {
    const u = res.url();
    const clean = u.replace(/\?.*$/, "");
    if (seen.has(clean)) return;
    seen.add(clean);
    if (res.request().resourceType() === "image" || /\.(jpg|webp|png)(\?|$)/.test(u)) {
      captured.push(u);
    }
  });

  try {
    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 45_000 });
    if (resp && resp.status() >= 400) { console.log(`  HTTP ${resp.status()}`); return []; }
    await sleep(2000);
    // Try clicking any 360 tab/button
    for (const sel of [
      '[class*="360"]', '[data-tab*="360"]', 'a[href*="360"]',
      'button:has-text("360")', '.view-360', '#tab-360',
    ]) {
      try {
        await page.click(sel, { timeout: 2000 });
        await sleep(2000);
        break;
      } catch { /* skip */ }
    }
    // Scroll
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await sleep(2000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(1500);
  } catch (e) {
    console.log(`  ERR: ${e instanceof Error ? e.message.slice(0, 80) : e}`);
  }
  return captured;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" },
    viewport: { width: 1440, height: 900 },
  });

  for (const { id, slug, site } of TARGETS) {
    let url: string;
    if (site === "autocar") {
      url = `https://www.autocarindia.com/bikes/${slug}/pictures/360view/`;
    } else {
      url = `https://www.carandbike.com/bikes/${slug}/images/`;
    }

    console.log(`\n[${id}]  ${url}`);
    const page = await ctx.newPage();
    const imgs = await visitAndCapture(page, url);
    await page.close();

    console.log(`  captured ${imgs.length} images`);
    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}`);
        console.log(`         [${frames.join(",")}]`);
      }
    } else {
      // Show all image URLs for manual inspection
      const relevant = imgs.filter(u => u.includes("360") || /\/\d+\.(?:jpg|webp|png)/i.test(u));
      if (relevant.length) {
        console.log(`  relevant URLs:`);
        relevant.slice(0, 8).forEach(u => console.log(`    ${u.slice(0, 120)}`));
      } else {
        console.log("  no sequences or 360 URLs found");
      }
    }
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
