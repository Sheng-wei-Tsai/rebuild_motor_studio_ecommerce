import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  // Honda Philippines
  { id: "ph-click125",  url: "https://www.honda.com.ph/motorcycles/click-125i" },
  { id: "ph-click2",    url: "https://www.honda.com.ph/motorcycles/click125" },
  { id: "ph-pcx",       url: "https://www.honda.com.ph/motorcycles/pcx" },
  { id: "ph-adv350",    url: "https://www.honda.com.ph/motorcycles/adv-350" },
  { id: "ph-list",      url: "https://www.honda.com.ph/motorcycles" },
  // Honda Vietnam
  { id: "vn-click125",  url: "https://www.honda.com.vn/xe-may/click-125i" },
  { id: "vn-pcx",       url: "https://www.honda.com.vn/xe-may/pcx-125" },
  { id: "vn-list",      url: "https://www.honda.com.vn/xe-may" },
  // Honda Malaysia
  { id: "my-click",     url: "https://www.honda.com.my/motorcycles/click-125i" },
  { id: "my-pcx",       url: "https://www.honda.com.my/motorcycles/pcx-125" },
  { id: "my-list",      url: "https://www.honda.com.my/motorcycles" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue; const n = parseInt(m[2], 10); if (n > 400) continue;
    const base = m[1];
    if (!groups.has(base)) groups.set(base, new Set()); groups.get(base)!.add(n);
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
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    try {
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
      if (resp && resp.status() >= 400) { console.log(`  HTTP ${resp.status()}`); await page.close(); continue; }
      await sleep(2000);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(1500);
      // Extract all page links
      const links = await page.evaluate(() =>
        Array.from(document.querySelectorAll("a[href]")).map(a => (a as HTMLAnchorElement).href)
      );
      const bikeLinks = links.filter(l => /click|pcx|adv|forza|cb300|wave|beat|supra/i.test(l));
      if (bikeLinks.length > 0) { console.log("  Bike links:"); bikeLinks.slice(0,4).forEach(l => console.log(`    ${l.slice(0,90)}`)); }
    } catch { console.log("  Timeout"); }
    await page.close();

    console.log(`  ${imgs.length} images`);
    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
    } else {
      const interesting = imgs.filter(u => /\.(jpg|png|webp)/i.test(u) && !/icon|logo|favicon|sprite|social|btn|arrow/i.test(u) && !u.includes("google") && !u.includes("facebook"));
      const domains = [...new Set(interesting.map(u => { try { return new URL(u).hostname; } catch { return "?"; } }))];
      if (domains.length) console.log(`  CDN: ${domains.slice(0,3).join(", ")}`);
      interesting.slice(0,4).forEach(u => console.log(`    ${u.slice(0,110)}`));
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
