import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  // MotorTrader Malaysia
  { id: "mt-honda-pcx",    url: "https://www.motortrader.com.my/bikes/honda/pcx" },
  { id: "mt-honda-adv",    url: "https://www.motortrader.com.my/bikes/honda/adv-350" },
  { id: "mt-honda-forza",  url: "https://www.motortrader.com.my/bikes/honda/forza-350" },
  { id: "mt-honda-cb300r", url: "https://www.motortrader.com.my/bikes/honda/cb300r" },
  { id: "mt-suz-gixxer",   url: "https://www.motortrader.com.my/bikes/suzuki/gixxer-sf-250" },
  { id: "mt-vespa-gts",    url: "https://www.motortrader.com.my/bikes/vespa/gts-300" },
  // OTO SG / MY
  { id: "oto-honda-pcx",   url: "https://sg.oto.com/honda/pcx-125/360" },
  { id: "oto-honda-adv",   url: "https://www.oto.com/Honda/adv-350/360" },
  // Paultan.org (Malaysia) 360 view
  { id: "pt-honda-pcx",    url: "https://paultan.org/motorcycle/honda/pcx-125/" },
  // BikeSales Australia
  { id: "au-honda-adv",    url: "https://www.bikesales.com.au/honda/adv350" },
  // Motordata Thailand
  { id: "md-pcx",          url: "https://www.motordata.co.th/honda-pcx-125" },
  // Mudah Malaysia - just for model info
  { id: "carbase-pcx",     url: "https://www.carbase.my/honda/pcx-125" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue;
    const n = parseInt(m[2], 10); if (n > 400) continue;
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
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
      if (resp && resp.status() >= 400) {
        console.log(`  HTTP ${resp.status()}`);
        await page.close();
        continue;
      }
      await sleep(1500);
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
        !/icon|logo|sprite|favicon|banner|social|btn|arrow|bg|ad/i.test(u) &&
        !u.includes("google") && !u.includes("facebook") && !u.includes("doubleclick")
      );
      const domains = [...new Set(interesting.map(u => { try { return new URL(u).hostname; } catch { return "?"; } }))];
      if (domains.length) console.log(`  CDN: ${domains.slice(0, 3).join(", ")}`);
      interesting.slice(0, 3).forEach(u => console.log(`    ${u.slice(0, 110)}`));
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
