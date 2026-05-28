/**
 * Deeply inspect Yamaha Taiwan and Honda Taiwan pages for 360° assets.
 * Captures all network requests (XHR, fetch, images), logs all sequential
 * image groups, and looks for 360-viewer JS config embedded in the page.
 */
import { chromium, type Page } from "playwright";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TARGETS = [
  { id: "yamaha-jog-125",  url: "https://www.yamaha-motor.com.tw/motor/motor_JOG",                                    referer: "https://www.yamaha-motor.com.tw/" },
  { id: "honda-adv350",    url: "https://moto.honda-taiwan.com.tw/motor/Detail/a3589a20-32e7-458f-bd49-3a366bd814ef", referer: "https://moto.honda-taiwan.com.tw/" },
  { id: "honda-forza350",  url: "https://moto.honda-taiwan.com.tw/motor/Detail/60cbbc93-98ce-43f8-987b-5e25f885c8fa", referer: "https://moto.honda-taiwan.com.tw/" },
  { id: "honda-pcx-125",   url: "https://moto.honda-taiwan.com.tw/motor/Detail/5e2a6e80-c7a6-4a83-be21-05c72d71a6ef", referer: "https://moto.honda-taiwan.com.tw/" },
  { id: "honda-cb300r",    url: "https://moto.honda-taiwan.com.tw/motor/Detail/4be3a99e-667c-4af7-a401-98a84182b0e8", referer: "https://moto.honda-taiwan.com.tw/" },
  { id: "honda-click125",  url: "https://moto.honda-taiwan.com.tw/motor/Detail/c8e5c977-8bc0-47e5-8c18-c2ef47e2a37a", referer: "https://moto.honda-taiwan.com.tw/" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue;
    const base = m[1]; const n = parseInt(m[2], 10);
    if (n > 500) continue;
    if (!groups.has(base)) groups.set(base, new Set());
    groups.get(base)!.add(n);
  }
  const out = new Map<string, number[]>();
  for (const [base, nums] of groups) {
    const sorted = [...nums].sort((a, b) => a - b);
    if (sorted.length >= 3) out.set(base, sorted);
  }
  return out;
}

async function inspect(page: Page, url: string, referer: string): Promise<{ images: string[]; xhr: string[]; html: string }> {
  const images: string[] = [];
  const xhr: string[] = [];
  const seen = new Set<string>();

  page.on("response", async (res) => {
    const u = res.url();
    const clean = u.replace(/\?.*$/, "");
    if (seen.has(clean)) return;
    seen.add(clean);
    const type = res.request().resourceType();
    if (type === "image") images.push(u);
    else if (type === "xhr" || type === "fetch") {
      if (u.includes("360") || u.includes("frame") || u.includes("view") || u.includes("spin")) {
        xhr.push(u);
      }
    }
  });

  let html = "";
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
    await sleep(3000);
    // Scroll to trigger lazy loads
    for (let s = 0; s <= 100; s += 25) {
      await page.evaluate((pct) => window.scrollTo(0, document.body.scrollHeight * pct / 100), s);
      await sleep(800);
    }
    await sleep(2000);
    // Get page HTML for JS config extraction
    html = await page.content();
  } catch (e) {
    html = await page.content().catch(() => "");
    console.log(`  ERR: ${e instanceof Error ? e.message.slice(0, 60) : e}`);
  }
  return { images, xhr, html };
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8" },
    viewport: { width: 1440, height: 900 },
  });

  for (const { id, url, referer } of TARGETS) {
    console.log(`\n[${id}]`);
    const page = await ctx.newPage();
    const { images, xhr, html } = await inspect(page, url, referer);
    await page.close();

    console.log(`  images: ${images.length}  xhr: ${xhr.length}`);

    const seqs = detectSequences(images);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
      }
    }

    if (xhr.length > 0) {
      console.log(`  360 XHR: ${xhr.slice(0, 5).join("\n           ")}`);
    }

    // Look for CDN roots from image URLs
    const cdnRoots = new Set<string>();
    for (const img of images) {
      const m = img.match(/^(https?:\/\/[^/]+(?:\/[^/]+){1,4})\//);
      if (m) cdnRoots.add(m[1]);
    }
    console.log(`  CDN roots:`);
    for (const root of cdnRoots) console.log(`    ${root}`);

    // Look for 360 patterns in HTML
    const html360 = html.match(/["'][^"']*360[^"']{0,100}["']/g) ?? [];
    const uniqueRefs = [...new Set(html360)].slice(0, 5);
    if (uniqueRefs.length) {
      console.log(`  HTML 360 refs: ${uniqueRefs.join(" | ")}`);
    }

    // Show all image URLs (first 20)
    console.log(`  All images (first 20):`);
    images.slice(0, 20).forEach(u => console.log(`    ${u.slice(0, 120)}`));
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
