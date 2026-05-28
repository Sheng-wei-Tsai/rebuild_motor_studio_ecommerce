import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });

  // First, discover the Honda Vietnam motorcycle listing to find bike URLs
  console.log("=== Honda VN listing ===");
  {
    const page = await ctx.newPage();
    const imgs: string[] = [];
    const seen = new Set<string>();
    page.on("response", res => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    await page.goto("https://www.honda.com.vn/xe-may", { waitUntil: "networkidle", timeout: 30_000 });
    await sleep(2000);
    // Extract links
    const links = await page.evaluate(() =>
      Array.from(document.querySelectorAll("a[href]")).map(a => ({ text: (a as HTMLAnchorElement).innerText.trim(), href: (a as HTMLAnchorElement).href }))
        .filter(a => a.href && a.href.includes("honda.com.vn") && !a.href.includes("javascript"))
    );
    const bikeLinks = links.filter(l => /pcx|click|adv|forza|cb300|wave|beat|airblade|lead/i.test(l.href + l.text));
    console.log("Bike links on VN site:");
    bikeLinks.slice(0, 10).forEach(l => console.log(`  "${l.text}" -> ${l.href}`));
    // Show CDN honda.com.vn images
    const cdnImgs = imgs.filter(u => u.includes("cdn.honda.com.vn") && /\.(jpg|png|webp)/i.test(u));
    cdnImgs.slice(0, 8).forEach(u => console.log(`  IMG: ${u.slice(0, 100)}`));
    await page.close();
  }

  // Honda Vietnam probe - try several URL patterns for Click125 and PCX
  const VN_TARGETS = [
    { id: "vn-click125-1", url: "https://www.honda.com.vn/xe-may/click-125i" },
    { id: "vn-click125-2", url: "https://www.honda.com.vn/xe-may/click125i" },
    { id: "vn-click125-3", url: "https://www.honda.com.vn/xe-may/click" },
    { id: "vn-pcx-1",      url: "https://www.honda.com.vn/xe-may/pcx" },
    { id: "vn-pcx-2",      url: "https://www.honda.com.vn/xe-may/pcx-160" },
    { id: "vn-adv-1",      url: "https://www.honda.com.vn/xe-may/adv-350" },
    { id: "vn-adv-2",      url: "https://www.honda.com.vn/xe-may/adv350" },
    { id: "vn-sh350",      url: "https://www.honda.com.vn/xe-may/sh350i" },
  ];

  for (const { id, url } of VN_TARGETS) {
    console.log(`\n[${id}]  ${url}`);
    const imgs: string[] = [];
    const seen = new Set<string>();
    const page = await ctx.newPage();
    page.on("response", res => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    try {
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
      if (resp && resp.status() >= 400) { console.log(`  HTTP ${resp.status()}`); await page.close(); continue; }
      await sleep(2000);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(1500);
    } catch { console.log("  Timeout"); }
    await page.close();

    const cdnImgs = imgs.filter(u => u.includes("cdn.honda.com.vn") && /\.(jpg|png|webp)/i.test(u));
    console.log(`  ${imgs.length} imgs, ${cdnImgs.length} Honda VN CDN imgs`);

    // Check for sequences
    const groups = new Map<string, Set<number>>();
    for (const url2 of imgs) {
      const m = url2.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png))$/i);
      if (!m) continue; const n = parseInt(m[2], 10); if (n > 400) continue;
      if (!groups.has(m[1])) groups.set(m[1], new Set()); groups.get(m[1])!.add(n);
    }
    for (const [base, nums] of groups) {
      const sorted = [...nums].sort((a,b)=>a-b);
      if (sorted.length >= 4) console.log(`  SEQ (${sorted.length}f): ${base}  [${sorted.join(",")}]`);
    }
    cdnImgs.slice(0, 5).forEach(u => console.log(`  ${u.slice(0, 110)}`));
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
