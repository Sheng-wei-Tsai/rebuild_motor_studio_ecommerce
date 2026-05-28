import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  // Honda US PowerSports
  { id: "us-cb300r",      url: "https://powersports.honda.com/motorcycles/sport/cb300r" },
  { id: "us-pcx125",      url: "https://powersports.honda.com/scooters/pcx125" },
  { id: "us-adv350",      url: "https://powersports.honda.com/scooters/adv350" },
  { id: "us-forza350",    url: "https://powersports.honda.com/scooters/forza350" },
  // Honda global site
  { id: "hgl-adv350",     url: "https://global.honda/en/products/motorcycles/adv350.html" },
  { id: "hgl-pcx125",     url: "https://global.honda/en/products/motorcycles/pcx125.html" },
  { id: "hgl-cb300r",     url: "https://global.honda/en/products/motorcycles/cb300r.html" },
  // Suzuki India (try several URL patterns)
  { id: "suzin-gixxer",   url: "https://www.suzukimotorcycle.co.in/motorcycle/gixxer" },
  { id: "suzin-swish",    url: "https://www.suzukimotorcycle.co.in/motorcycle/swish" },
  { id: "suzin-list",     url: "https://www.suzukimotorcycle.co.in/motorcycle" },
  // Suzuki Australia
  { id: "suzau-gixxer",   url: "https://www.suzukimotorcycles.com.au/bikes/road/gsxs250" },
  // Vespa IT (try piaggio's own Italian site which may not block)
  { id: "piag-it-gts",    url: "https://www.piaggio.com/it_IT/motorcycle/vespa/vespa-gts-300-hpe/" },
  // Try Vespa US which might use AWS CDN
  { id: "vespa-us2",      url: "https://www.vespausa.com/en-US/models/gts/gts-300-super/" },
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
      await sleep(2000);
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
      const interesting = imgs.filter(u =>
        /\.(jpg|png|webp)/i.test(u) &&
        !/icon|logo|sprite|favicon|banner|social|btn|arrow|bg|header/i.test(u) &&
        !u.includes("google") && !u.includes("facebook") && !u.includes("youtube")
      );
      const domains = [...new Set(interesting.map(u => { try { return new URL(u).hostname; } catch { return "?"; } }))];
      if (domains.length) console.log(`  CDN: ${domains.slice(0, 3).join(", ")}`);
      interesting.slice(0, 3).forEach(u => console.log(`    ${u.slice(0, 110)}`));
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
