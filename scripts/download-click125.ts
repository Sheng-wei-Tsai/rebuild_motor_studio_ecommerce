import { chromium } from "playwright";
import * as fs from "fs";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });

  // Try KindPNG - navigate to image page and extract full image URL
  console.log("Probing KindPNG for full image...");
  {
    const page = await ctx.newPage();
    const imgBufs: { url: string; size: number }[] = [];
    page.on("response", async (res) => {
      if (res.request().resourceType() === "image") {
        try {
          const buf = await res.body();
          imgBufs.push({ url: res.url(), size: buf.length });
        } catch {}
      }
    });
    await page.goto("https://www.kindpng.com/imgv/TbbxwJJ_honda-click-125i-anchor-gray-metallic-hd-png/", { waitUntil: "networkidle", timeout: 25_000 });
    await sleep(2000);
    imgBufs.sort((a, b) => b.size - a.size);
    imgBufs.slice(0, 5).forEach(i => console.log(`  ${i.size}B: ${i.url.slice(0, 100)}`));
    await page.close();
  }

  // Try NicePNG - navigate to full image page
  console.log("\nProbing NicePNG for full image...");
  {
    const page = await ctx.newPage();
    const imgBufs: { url: string; size: number; buf: Buffer }[] = [];
    page.on("response", async (res) => {
      if (res.request().resourceType() === "image") {
        try {
          const buf = await res.body();
          imgBufs.push({ url: res.url(), size: buf.length, buf });
        } catch {}
      }
    });
    await page.goto("https://www.nicepng.com/maxp/u2q8t4u2w7u2y3w7/", { waitUntil: "networkidle", timeout: 25_000 });
    await sleep(2000);
    imgBufs.sort((a, b) => b.size - a.size);
    const top = imgBufs[0];
    if (top && top.size > 50000) {
      console.log(`  Best: ${top.size}B: ${top.url.slice(0, 100)}`);
      fs.writeFileSync("public/bikes/honda-click125/src_nice.png", top.buf);
      console.log("  Saved to src_nice.png");
    }
    imgBufs.slice(0, 5).forEach(i => console.log(`  ${i.size}B: ${i.url.slice(0, 100)}`));
    await page.close();
  }

  // Also try CleanPNG
  console.log("\nProbing CleanPNG for Honda Click 125i...");
  {
    const page = await ctx.newPage();
    const imgBufs: { url: string; size: number; buf: Buffer }[] = [];
    page.on("response", async (res) => {
      if (res.request().resourceType() === "image") {
        try {
          const buf = await res.body();
          imgBufs.push({ url: res.url(), size: buf.length, buf });
        } catch {}
      }
    });
    await page.goto("https://www.cleanpng.com/free/click-125i.html", { waitUntil: "networkidle", timeout: 25_000 });
    await sleep(2000);
    imgBufs.sort((a, b) => b.size - a.size);
    const top = imgBufs.find(i => /\.(png|jpg)/i.test(i.url) && i.size > 30000);
    if (top) {
      console.log(`  Best: ${top.size}B: ${top.url.slice(0, 100)}`);
      fs.writeFileSync("public/bikes/honda-click125/src_clean.png", top.buf);
    }
    imgBufs.slice(0, 5).forEach(i => console.log(`  ${i.size}B: ${i.url.slice(0, 100)}`));
    await page.close();
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
