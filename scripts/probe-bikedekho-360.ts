import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  // BikeDekho 360 pages (format: /360-view/{brand}/{model}/)
  { id: "bd360-gixxer",     url: "https://www.bikedekho.com/360-view/suzuki/gixxer-250/" },
  { id: "bd360-gixxersf",   url: "https://www.bikedekho.com/360-view/suzuki/gixxer-sf-250/" },
  { id: "bd360-cb300r",     url: "https://www.bikedekho.com/360-view/honda/cb300r/" },
  { id: "bd360-pcx125",     url: "https://www.bikedekho.com/360-view/honda/pcx-125/" },
  { id: "bd360-activa6g",   url: "https://www.bikedekho.com/360-view/honda/activa-6g/" },
  // CarDekho bike 360 (uses different path)
  { id: "cd360-gixxer",     url: "https://www.cardekho.com/bikes/suzuki/gixxer-250/360-view" },
  { id: "cd360-gixxersf",   url: "https://www.cardekho.com/bikes/suzuki/gixxer-sf-250/360-view" },
  { id: "cd360-cb300r",     url: "https://www.cardekho.com/bikes/honda/cb300r/360-view" },
  { id: "cd360-vespa-gts",  url: "https://www.cardekho.com/bikes/vespa/gts-300/360-view" },
  // ZigWheels 360 (CarDekho group, different slugs)
  { id: "zw360-gixxer",     url: "https://www.zigwheels.com/bikes/Suzuki/gixxer-sf/specifications?viewType=360" },
  { id: "zw360-cb300r",     url: "https://www.zigwheels.com/bikes/Honda/cb-300r/360-view" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue;
    const n = parseInt(m[2], 10);
    if (n > 400) continue;
    const base = m[1];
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

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });

  for (const { id, url } of TARGETS) {
    console.log(`\n[${id}]  ${url}`);
    const imgs: string[] = [];
    const seen = new Set<string>();
    const page = await ctx.newPage();
    page.on("response", (res) => {
      const u = res.url();
      const clean = u.replace(/\?.*$/, "");
      if (!seen.has(clean)) {
        seen.add(clean);
        if (res.request().resourceType() === "image") imgs.push(u);
      }
    });
    try {
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 35_000 });
      if (resp && resp.status() >= 400) {
        console.log(`  HTTP ${resp.status()}`);
        await page.close();
        continue;
      }
      await sleep(2500);
      // Try clicking a 360 button if present
      for (const sel of ["button.360", "[data-tab='360']", "a.view-360", ".btn-360", "[aria-label='360']", ".rotate-view"]) {
        const btn = page.locator(sel).first();
        if (await btn.isVisible().catch(() => false)) {
          await btn.click();
          await sleep(1500);
          break;
        }
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(1500);
    } catch { console.log("  Timeout"); }
    await page.close();

    console.log(`  ${imgs.length} images`);
    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
      }
    } else {
      const cdn = imgs.filter(u => u.includes("aeplcdn") || u.includes("imgd") || u.includes("bikedekho") || u.includes("cardekho"));
      if (cdn.length) {
        console.log(`  CarDekho/BikeDekho CDN (${cdn.length}):`);
        cdn.slice(0, 5).forEach(u => console.log(`    ${u.slice(0, 120)}`));
      } else {
        const interesting = imgs.filter(u => /\.(jpg|png|webp)/i.test(u) && !u.includes("google") && !u.includes("facebook"));
        interesting.slice(0, 3).forEach(u => console.log(`    ${u.slice(0, 100)}`));
      }
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
