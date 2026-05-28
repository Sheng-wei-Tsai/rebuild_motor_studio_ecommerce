import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  // Honda UK / Europe
  { id: "huk-adv350",   url: "https://www.honda.co.uk/motorcycles/range/adventure/adv350/overview.html" },
  { id: "huk-forza350", url: "https://www.honda.co.uk/motorcycles/range/sports/forza350/overview.html" },
  { id: "huk-cb300r",   url: "https://www.honda.co.uk/motorcycles/range/sports/cb300r/overview.html" },
  { id: "huk-pcx125",   url: "https://www.honda.co.uk/motorcycles/range/scooter/pcx125/overview.html" },
  // Honda Germany
  { id: "hde-adv350",   url: "https://www.honda.de/motorcycles/range/adventure/adv350/overview.html" },
  { id: "hde-cb300r",   url: "https://www.honda.de/motorcycles/range/sports/cb300r/overview.html" },
  // Suzuki UK
  { id: "suzuk-gixxer",   url: "https://www.suzuki.co.uk/bikes/road/sport/gsx-s250" },
  { id: "suzuk-swish",    url: "https://www.suzuki.co.uk/bikes/road/scooters/swish" },
  { id: "suzuk-burgman",  url: "https://www.suzuki.co.uk/bikes/road/scooters/burgman-street-125ex" },
  // Suzuki Germany
  { id: "suzde-gixxersf", url: "https://www.suzuki.de/motorrad/gsx-s250" },
  // Vespa UK (try piaggio group regional)
  { id: "vespa-uk",     url: "https://www.vespa.com/uk_EN/models/gts/gts-300-hpe/" },
  { id: "vespa-us",     url: "https://www.vespausa.com/models/gts-super-300/" },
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
        !/icon|logo|sprite|favicon|banner|social|btn|arrow|bg/i.test(u) &&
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
