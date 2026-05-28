import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  // Honda Taiwan - using GUIDs from data.ts
  { id: "honda-adv350",    url: "https://moto.honda-taiwan.com.tw/motor/Detail/a3589a20-32e7-458f-bd49-3a366bd814ef" },
  { id: "honda-forza350",  url: "https://moto.honda-taiwan.com.tw/motor/Detail/60cbbc93-98ce-43f8-987b-5e25f885c8fa" },
  { id: "honda-cb300r",    url: "https://moto.honda-taiwan.com.tw/motor/Detail/4be3a99e-667c-4af7-a401-98a84182b0e8" },
  // Honda Taiwan motor listing to find PCX/Click
  { id: "honda-list",      url: "https://moto.honda-taiwan.com.tw/motor" },
  // Vespa Taiwan - alternate URL approach
  { id: "vespa-gts300",    url: "https://www.vespa.com/tw_ZH/models/gts/gts-300-hpe/" },
  // Vespa IT locale which might not block
  { id: "vespa-gts300-it", url: "https://www.vespa.com/it_IT/models/gts/gts-300-hpe/" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png))$/i);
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
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 40_000 });
      if (resp && resp.status() >= 400) {
        console.log(`  HTTP ${resp.status()}`);
        await page.close();
        continue;
      }
      await sleep(3000);
      // Try dragging / rotating a 360 viewer if present
      const canvas = page.locator("canvas").first();
      if (await canvas.isVisible().catch(() => false)) {
        const box = await canvas.boundingBox();
        if (box) {
          await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 30 });
          await page.mouse.up();
          await sleep(2000);
        }
      }
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(1500);
    } catch (e: any) {
      console.log(`  Error: ${e.message?.slice(0, 80)}`);
    }
    await page.close();

    console.log(`  ${imgs.length} images captured`);
    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
      }
    } else {
      // Print unique CDN domains seen
      const domains = new Set(imgs.map(u => { try { return new URL(u).hostname; } catch { return "?"; } }));
      console.log(`  Domains: ${[...domains].join(", ")}`);
      // Print interesting URLs (potential bike images)
      const interesting = imgs.filter(u => /\.(jpg|png|webp)/i.test(u) && !/icon|logo|sprite|thumb|favicon/i.test(u));
      interesting.slice(0, 8).forEach(u => console.log(`    ${u.slice(0, 120)}`));
    }
  }
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
