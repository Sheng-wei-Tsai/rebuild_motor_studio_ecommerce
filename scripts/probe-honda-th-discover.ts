import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// First discover the Honda Thailand bike listing, then probe individual pages
const DISCOVERY = [
  { id: "th-root",      url: "https://www.honda.co.th/" },
  { id: "th-motor",     url: "https://www.honda.co.th/motorcycle/" },
  { id: "th-motor-en",  url: "https://www.honda.co.th/en/motorcycle/" },
  // Try direct bike URLs on Honda TH
  { id: "th-pcx",       url: "https://www.honda.co.th/th/pcx/" },
  { id: "th-adv350-2",  url: "https://www.honda.co.th/th/adv350/" },
  { id: "th-forza350",  url: "https://www.honda.co.th/th/forza350/" },
  { id: "th-click125",  url: "https://www.honda.co.th/th/click125i/" },
  // Honda Indonesia (similar models as TH)
  { id: "id-pcx",       url: "https://www.astra-honda.com/product/pcx-160" },
  { id: "id-adv",       url: "https://www.astra-honda.com/product/adv160" },
  { id: "id-list",      url: "https://www.astra-honda.com/product" },
  // Suzuki Philippines for correct models
  { id: "suz-ph-gixxer", url: "https://www.suzuki.com.ph/motorcycles/sport/gixxer-250" },
  { id: "suz-ph-list",   url: "https://www.suzuki.com.ph/motorcycles" },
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

  for (const { id, url } of DISCOVERY) {
    console.log(`\n[${id}]  ${url}`);
    const imgs: string[] = [];
    const links: string[] = [];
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
      await sleep(2000);
      // Collect all href links on the page
      const hrefs = await page.evaluate(() =>
        Array.from(document.querySelectorAll("a[href]")).map((a: Element) => (a as HTMLAnchorElement).href).filter(h => h && !h.startsWith("javascript"))
      );
      links.push(...hrefs);
    } catch { console.log("  Timeout"); }
    await page.close();

    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
      }
    } else {
      // Show page links that look like bike product pages
      const bikeLinks = links.filter(l => /pcx|adv|forza|cb300|click|gixxer|swish|burgman|vespa|gts|sprint|primavera/i.test(l));
      if (bikeLinks.length > 0) {
        console.log(`  Bike links found (${bikeLinks.length}):`);
        bikeLinks.slice(0, 6).forEach(l => console.log(`    ${l.slice(0, 100)}`));
      } else {
        console.log(`  ${imgs.length} imgs, ${links.length} links — no bike links`);
        links.slice(0, 3).forEach(l => console.log(`    ${l.slice(0, 80)}`));
      }
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
