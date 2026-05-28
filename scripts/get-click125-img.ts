import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });

  // Sources for Honda Click125i PNG images
  const SOURCES = [
    { id: "nicepng",  url: "https://www.nicepng.com/maxp/u2q8t4u2w7u2y3w7/" },
    { id: "kindpng",  url: "https://www.kindpng.com/imgv/TbbxwJJ_honda-click-125i-anchor-gray-metallic-hd-png/" },
    { id: "pngegg",   url: "https://www.pngegg.com/en/png-wmeen" },
    { id: "hiclipart",url: "https://www.hiclipart.com/free-transparent-background-png-clipart-ztffm" },
  ];

  for (const { id, url } of SOURCES) {
    console.log(`\n[${id}] ${url}`);
    const page = await ctx.newPage();
    const imgs: string[] = [];
    const seen = new Set<string>();
    page.on("response", res => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    try {
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 25_000 });
      if (resp && resp.status() >= 400) { console.log(`  HTTP ${resp.status()}`); await page.close(); continue; }
      await sleep(1500);
      // Look for the main bike image
      const imgSrcs = await page.evaluate(() =>
        Array.from(document.querySelectorAll("img")).map(i => ({ src: i.src, width: i.naturalWidth, height: i.naturalHeight }))
          .filter(i => i.width > 300 && i.height > 200)
      );
      imgSrcs.forEach(i => console.log(`  ${i.width}x${i.height}: ${i.src.slice(0, 100)}`));

      // Also look for download links
      const links = await page.evaluate(() =>
        Array.from(document.querySelectorAll("a[href]")).map(a => (a as HTMLAnchorElement).href)
          .filter(h => /\.(png|jpg|webp)/i.test(h) && !/thumb/i.test(h))
      );
      if (links.length) {
        console.log(`  PNG download links:`);
        links.slice(0, 3).forEach(l => console.log(`    ${l.slice(0, 100)}`));
      }
    } catch { console.log("  Timeout"); }
    await page.close();

    // Show high-res PNGs from network
    const pngs = imgs.filter(u => /\.(png|jpg)/i.test(u) && !u.includes("thumb") && !u.includes("icon") && !u.includes("logo"));
    pngs.forEach(u => console.log(`  NET: ${u.slice(0, 100)}`));
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
