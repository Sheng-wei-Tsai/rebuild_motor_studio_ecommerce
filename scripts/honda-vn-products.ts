import { chromium } from "playwright";
import * as fs from "fs";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  const allImgs: { url: string; buf: Buffer; size: number }[] = [];
  const seen = new Set<string>();

  page.on("response", async (res) => {
    const u = res.url(); const c = u.replace(/\?.*$/, "");
    if (seen.has(c)) return; seen.add(c);
    if (res.request().resourceType() === "image") {
      try {
        const buf = await res.body();
        if (buf.length > 20000 && /\.(jpg|jpeg|png|webp)/i.test(c)) {
          allImgs.push({ url: u, buf, size: buf.length });
        }
      } catch {}
    }
  });

  console.log("Loading Honda VN motorcycle listing...");
  await page.goto("https://www.honda.com.vn/xe-may", { waitUntil: "networkidle", timeout: 30_000 });
  await sleep(2000);

  // Slowly scroll down to trigger lazy loading
  const height = await page.evaluate(() => document.body.scrollHeight);
  console.log(`Page height: ${height}px`);

  for (let y = 0; y < height; y += 300) {
    await page.evaluate((scrollY) => window.scrollTo(0, scrollY), y);
    await sleep(300);
  }
  await sleep(2000);

  console.log(`\nCaptured ${allImgs.length} images > 20KB:`);
  allImgs.sort((a, b) => b.size - a.size);

  // Filter for bike product images
  const bikeImgs = allImgs.filter(i => i.url.includes("cdn.honda.com.vn") && !/banner/i.test(i.url));
  console.log(`Honda VN CDN non-banner images: ${bikeImgs.length}`);
  bikeImgs.slice(0, 10).forEach(i => console.log(`  ${i.size}B: ${i.url.slice(0, 110)}`));

  // Also look for Click125, PCX, ADV in URL paths
  const specific = allImgs.filter(i => /click|pcx|adv|forza|cb300/i.test(i.url));
  console.log(`\nBike-specific images: ${specific.length}`);
  specific.forEach(i => console.log(`  ${i.size}B: ${i.url.slice(0, 110)}`));

  // Show all images from Honda VN CDN
  const all_cdn = allImgs.filter(i => i.url.includes("cdn.honda.com.vn"));
  console.log(`\nAll cdn.honda.com.vn images (${all_cdn.length}):`);
  all_cdn.forEach(i => console.log(`  ${i.size}B: ${i.url.slice(0, 110)}`));

  // Extract links that might be bike product pages
  const links = await page.evaluate(() =>
    Array.from(document.querySelectorAll("a[href]")).map(a => ({ text: (a as HTMLAnchorElement).innerText.trim().slice(0,30), href: (a as HTMLAnchorElement).href }))
      .filter(a => a.href.includes("honda.com.vn"))
  );
  const bikeLinks = links.filter(l => /xe-may|click|pcx|adv|sh|vision|wave|airblade/i.test(l.href + l.text));
  console.log(`\nBike links: ${bikeLinks.length}`);
  bikeLinks.slice(0, 10).forEach(l => console.log(`  "${l.text}" -> ${l.href.slice(0,90)}`));

  await page.close();
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
