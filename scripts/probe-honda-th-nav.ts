import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function probeForSequences(imgs: string[]): Promise<void> {
  const groups = new Map<string, Set<number>>();
  for (const url of imgs) {
    const m = url.replace(/\?.*$/, "").match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue; const n = parseInt(m[2], 10); if (n > 400) continue;
    if (!groups.has(m[1])) groups.set(m[1], new Set()); groups.get(m[1])!.add(n);
  }
  for (const [base, nums] of groups) {
    const sorted = [...nums].sort((a,b)=>a-b);
    if (sorted.length >= 4) console.log(`  SEQ (${sorted.length}f): ${base}  [${sorted.join(",")}]`);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });

  // Honda Thailand - click on motorcycle nav link
  console.log("=== Honda Thailand navigate to motorcycles ===");
  {
    const page = await ctx.newPage();
    await page.goto("https://www.honda.co.th/", { waitUntil: "networkidle", timeout: 30_000 });
    await sleep(2000);

    // Try to find a motorcycle-related link
    const text = await page.evaluate(() => {
      const anchors = Array.from(document.querySelectorAll("a"));
      return anchors.map(a => ({ text: a.innerText.trim(), href: a.href }))
        .filter(a => a.text && a.href && !a.href.includes("javascript"));
    });
    const motorLinks = text.filter(a => /motor|bike|scoot|pcx|adv|click|cub|wave|scoopy|forza/i.test(a.text + a.href));
    console.log("Motor-related links:");
    motorLinks.forEach(a => console.log(`  "${a.text}" -> ${a.href.slice(0, 80)}`));

    // Show all nav-level links
    const navLinks = text.filter(a => a.href.includes("honda.co.th") && a.href.length < 60);
    console.log("\nShort Honda TH links:");
    navLinks.slice(0, 15).forEach(a => console.log(`  "${a.text}" -> ${a.href}`));
    await page.close();
  }

  // Try Honda JP ADV350 and CB300R pages
  for (const { id, url } of [
    { id: "jp-adv350",  url: "https://www.honda.co.jp/ADV350/" },
    { id: "jp-cb300r",  url: "https://www.honda.co.jp/CB300R/" },
    { id: "jp-forza",   url: "https://www.honda.co.jp/FORZA/" },
    { id: "jp-click125",url: "https://www.honda.co.jp/CLICK125/" },
  ]) {
    console.log(`\n=== [${id}] ${url} ===`);
    const imgs: string[] = [];
    const seen = new Set<string>();
    const page = await ctx.newPage();
    page.on("response", res => {
      const u = res.url(); const c = u.replace(/\?.*$/, "");
      if (!seen.has(c)) { seen.add(c); if (res.request().resourceType() === "image") imgs.push(u); }
    });
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
      await sleep(2000);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(1500);
    } catch { console.log("  Timeout/404"); }
    await page.close();
    console.log(`  ${imgs.length} images`);
    await probeForSequences(imgs);
    // Show honda.co.jp images
    const jpImgs = imgs.filter(u => u.includes("honda.co.jp") && /\.(jpg|png|webp)/i.test(u));
    jpImgs.slice(0, 5).forEach(u => console.log(`  ${u.slice(0, 110)}`));
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
