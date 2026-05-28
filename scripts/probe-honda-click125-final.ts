import { chromium } from "playwright";
import * as fs from "fs";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });

  // Try Honda Philippines - they have Click125
  const PH_URLS = [
    "https://www.honda.com.ph/motorcycles/scooter",
    "https://www.honda.com.ph/motorcycles/click-125i-s",
    "https://www.honda.com.ph/motorcycles/click125i",
    "https://www.honda.com.ph/bikes",
    "https://www.honda.com.ph/",
  ];

  for (const url of PH_URLS) {
    console.log(`\n[PH] ${url}`);
    const page = await ctx.newPage();
    const allImgs: { url: string; buf: Buffer; size: number }[] = [];
    const seen = new Set<string>();

    page.on("response", async (res) => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (seen.has(c)) return; seen.add(c);
      if (res.request().resourceType() === "image") {
        try {
          const buf = await res.body();
          allImgs.push({ url: u, buf, size: buf.length });
        } catch {}
      }
    });

    try {
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
      if (resp && resp.status() >= 400) { console.log(`  HTTP ${resp.status()}`); await page.close(); continue; }
      await sleep(2000);

      // Scroll slowly
      const h = await page.evaluate(() => document.body.scrollHeight);
      for (let y = 0; y < h; y += 400) {
        await page.evaluate((sy) => window.scrollTo(0, sy), y);
        await sleep(200);
      }
      await sleep(1500);

      // Look for bike links
      const links = await page.evaluate(() =>
        Array.from(document.querySelectorAll("a[href]")).map(a => (a as HTMLAnchorElement).href).filter(h => h)
      );
      const clickLinks = links.filter(l => /click/i.test(l));
      clickLinks.forEach(l => console.log(`  Click link: ${l.slice(0,90)}`));

    } catch { console.log("  Timeout"); }
    await page.close();

    // Find large images
    allImgs.sort((a, b) => b.size - a.size);
    const bikeImgs = allImgs.filter(i => i.size > 30000 && /\.(jpg|png|webp)/i.test(i.url) && !/icon|logo|favicon|sprite/i.test(i.url));
    bikeImgs.slice(0, 5).forEach(i => console.log(`  ${i.size}B: ${i.url.slice(0, 100)}`));

    // Save if there's a click125 image
    const click125 = allImgs.find(i => /click/i.test(i.url) && i.size > 20000);
    if (click125) {
      console.log(`  SAVING Click125: ${click125.url}`);
      fs.writeFileSync("public/bikes/honda-click125/main_src.png", click125.buf);
      break;
    }
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
