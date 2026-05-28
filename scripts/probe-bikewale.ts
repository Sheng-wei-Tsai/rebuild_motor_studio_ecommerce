import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  { id: "honda-adv350",     url: "https://www.bikewale.com/honda-bikes/adv-350/360-view/" },
  { id: "honda-cb300r",     url: "https://www.bikewale.com/honda-bikes/cb300r/360-view/" },
  { id: "vespa-gts300",     url: "https://www.bikewale.com/vespa-scooters/gts-300/360-view/" },
  { id: "vespa-sprint",     url: "https://www.bikewale.com/vespa-scooters/sprint-150/360-view/" },
  { id: "suzuki-gixxer-sf", url: "https://www.bikewale.com/suzuki-bikes/gixxer-sf-250/360-view/" },
  { id: "suzuki-gixxer",    url: "https://www.bikewale.com/suzuki-bikes/gixxer-250/360-view/" },
  { id: "honda-pcx",        url: "https://www.bikewale.com/honda-bikes/activa-6g/360-view/" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png))$/i);
    if (!m) continue;
    const base = m[1]; const n = parseInt(m[2], 10);
    if (n > 200) continue;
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
      if (!seen.has(clean)) { seen.add(clean); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    try {
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 35_000 });
      if (resp && resp.status() >= 400) { console.log(`  HTTP ${resp.status()}`); await page.close(); continue; }
      await sleep(3000);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(2000);
    } catch { /* timeout */ }
    await page.close();

    console.log(`  ${imgs.length} images`);
    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
      }
    } else {
      const cdn = imgs.filter(u => u.includes("aeplcdn") || u.includes("imgd"));
      if (cdn.length) {
        console.log(`  CDN URLs (${cdn.length}):`);
        cdn.slice(0, 6).forEach(u => console.log(`    ${u.slice(0, 120)}`));
      } else {
        console.log("  no sequences or CDN images");
        imgs.slice(0, 5).forEach(u => console.log(`    ${u.slice(0, 100)}`));
      }
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
