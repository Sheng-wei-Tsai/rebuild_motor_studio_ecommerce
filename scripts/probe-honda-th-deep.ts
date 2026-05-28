import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });

  // First, discover what links Honda Thailand has
  console.log("=== Honda Thailand root page ===");
  {
    const page = await ctx.newPage();
    const imgs: string[] = [];
    const seen = new Set<string>();
    page.on("response", res => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    await page.goto("https://www.honda.co.th/", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await sleep(3000);
    // Get all links
    const links = await page.evaluate(() =>
      Array.from(document.querySelectorAll("a[href]")).map(a => (a as HTMLAnchorElement).href)
    );
    // Get page text to find model names
    const text = await page.evaluate(() => document.body.innerText.slice(0, 2000));
    const motorLinks = links.filter(l => /pcx|adv|forza|click|cb300|dio|vision|wave|cub/i.test(l));
    console.log("Motor links:");
    motorLinks.slice(0, 10).forEach(l => console.log(`  ${l}`));
    console.log(`\nPage text snippet: ${text.slice(0, 300)}`);
    console.log(`\nAll images (${imgs.length}):`);
    imgs.slice(0, 8).forEach(u => console.log(`  ${u.slice(0, 110)}`));
    await page.close();
  }

  // Try Honda JP
  console.log("\n=== Honda Japan PCX ===");
  {
    const page = await ctx.newPage();
    const imgs: string[] = [];
    const seen = new Set<string>();
    page.on("response", res => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    try {
      await page.goto("https://www.honda.co.jp/PCX/", { waitUntil: "networkidle", timeout: 30_000 });
      await sleep(2000);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(1500);
    } catch { console.log("  Timeout"); }
    console.log(`  ${imgs.length} images`);
    // Show product images
    const prod = imgs.filter(u => /pcx|motor|bike|model/i.test(u) && /\.(jpg|png|webp)/i.test(u));
    prod.slice(0, 8).forEach(u => console.log(`  ${u.slice(0, 110)}`));
    // Check for sequences
    const groups = new Map<string, Set<number>>();
    for (const url of imgs) {
      const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png))$/i);
      if (!m) continue; const n = parseInt(m[2], 10); if (n > 400) continue;
      if (!groups.has(m[1])) groups.set(m[1], new Set()); groups.get(m[1])!.add(n);
    }
    for (const [base, nums] of groups) {
      const sorted = [...nums].sort((a,b)=>a-b);
      if (sorted.length >= 4) console.log(`  SEQ (${sorted.length}f): ${base}  [${sorted.join(",")}]`);
    }
    await page.close();
  }

  // Honda Japan ADV
  console.log("\n=== Honda Japan ADV350 ===");
  {
    const page = await ctx.newPage();
    const imgs: string[] = [];
    const seen = new Set<string>();
    page.on("response", res => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    try {
      await page.goto("https://www.honda.co.jp/ADV350/", { waitUntil: "networkidle", timeout: 30_000 });
      await sleep(2000);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(1500);
    } catch { console.log("  Timeout"); }
    console.log(`  ${imgs.length} images`);
    const prod = imgs.filter(u => /adv|motor|bike|model/i.test(u) && /\.(jpg|png|webp)/i.test(u));
    prod.slice(0, 6).forEach(u => console.log(`  ${u.slice(0, 110)}`));
    const groups = new Map<string, Set<number>>();
    for (const url of imgs) {
      const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png))$/i);
      if (!m) continue; const n = parseInt(m[2], 10); if (n > 400) continue;
      if (!groups.has(m[1])) groups.set(m[1], new Set()); groups.get(m[1])!.add(n);
    }
    for (const [base, nums] of groups) {
      const sorted = [...nums].sort((a,b)=>a-b);
      if (sorted.length >= 4) console.log(`  SEQ (${sorted.length}f): ${base}  [${sorted.join(",")}]`);
    }
    await page.close();
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
