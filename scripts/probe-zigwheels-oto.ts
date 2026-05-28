import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  // ZigWheels (CarDekho group) - India
  { id: "zw-honda-adv350",  url: "https://www.zigwheels.com/bikes/Honda/ADV-350/47534/" },
  { id: "zw-honda-pcx125",  url: "https://www.zigwheels.com/bikes/Honda/PCX-125/" },
  { id: "zw-honda-forza350",url: "https://www.zigwheels.com/bikes/Honda/Forza-350/" },
  { id: "zw-honda-cb300r",  url: "https://www.zigwheels.com/bikes/Honda/CB-300R/31590/" },
  { id: "zw-suzuki-gixxer", url: "https://www.zigwheels.com/bikes/Suzuki/Gixxer-250/" },
  { id: "zw-suzuki-gixxersf",url: "https://www.zigwheels.com/bikes/Suzuki/Gixxer-SF-250/" },
  { id: "zw-vespa-gts300",  url: "https://www.zigwheels.com/bikes/Vespa/GTS-300/" },
  // OTO Thailand
  { id: "oto-honda-pcx",    url: "https://www.oto.com/Honda/pcx" },
  { id: "oto-honda-adv350", url: "https://www.oto.com/Honda/adv350" },
  { id: "oto-vespa-gts",    url: "https://www.oto.com/Vespa/gts300" },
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
        const rt = res.request().resourceType();
        if (rt === "image" || /\.(jpg|jpeg|png|webp)/i.test(clean)) imgs.push(u);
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
      await sleep(2000);
    } catch (e: any) {
      console.log(`  Timeout/Error`);
    }
    await page.close();

    console.log(`  ${imgs.length} images`);
    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
      }
    } else {
      const interesting = imgs.filter(u => /\.(jpg|png|webp)/i.test(u) && !/icon|logo|sprite|thumb|favicon/i.test(u) && !u.includes("google") && !u.includes("facebook"));
      const domains = [...new Set(interesting.map(u => { try { return new URL(u).hostname; } catch { return "?"; } }))];
      console.log(`  CDN domains: ${domains.join(", ")}`);
      interesting.slice(0, 5).forEach(u => console.log(`    ${u.slice(0, 120)}`));
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
