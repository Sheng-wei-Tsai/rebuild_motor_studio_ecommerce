import { chromium } from "playwright";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Honda Taiwan GUIDs from data.ts
const HONDA_TW = [
  { id: "honda-adv350",   guid: "a3589a20-32e7-458f-bd49-3a366bd814ef" },
  { id: "honda-forza350", guid: "60cbbc93-98ce-43f8-987b-5e25f885c8fa" },
  { id: "honda-cb300r",   guid: "4be3a99e-667c-4af7-a401-98a84182b0e8" },
];

// Other targets
const OTHER_TARGETS = [
  // Suzuki India (correct URLs)
  { id: "suzuki-in-gixxer",   url: "https://www.suzukimotorcycle.co.in/motorcycles/gixxer" },
  { id: "suzuki-in-gixxersf", url: "https://www.suzukimotorcycle.co.in/motorcycles/gixxer-sf" },
  // Suzuki Indonesia
  { id: "suzuki-id-swish",    url: "https://www.suzuki.co.id/motorcycle/swish" },
  { id: "suzuki-id-burgman",  url: "https://www.suzuki.co.id/motorcycle/burgman-street" },
  // KYMCO RTS-R-165 alternate URL
  { id: "kymco-rts-alt1",     url: "https://www.kymco.com.tw/motor/rts-r" },
  { id: "kymco-rts-alt2",     url: "https://www.kymco.com.tw/motor/rts165" },
  { id: "kymco-rts-alt3",     url: "https://www.kymco.com.tw/motor/rts-165" },
  // BikeDekho for Honda/Suzuki
  { id: "bd-honda-pcx",       url: "https://www.bikedekho.com/honda/pcx-125" },
  { id: "bd-honda-adv350",    url: "https://www.bikedekho.com/honda/adv-350" },
  { id: "bd-suzuki-gixxer",   url: "https://www.bikedekho.com/suzuki/gixxer-250" },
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

  // Probe Honda Taiwan with API intercept
  console.log("=== Honda Taiwan API probe ===");
  for (const { id, guid } of HONDA_TW) {
    const url = `https://moto.honda-taiwan.com.tw/motor/Detail/${guid}`;
    console.log(`\n[${id}]  ${url}`);
    const imgs: string[] = [];
    const apis: string[] = [];
    const seen = new Set<string>();
    const page = await ctx.newPage();
    page.on("response", (res) => {
      const u = res.url();
      const clean = u.replace(/\?.*$/, "");
      if (!seen.has(clean)) {
        seen.add(clean);
        const rt = res.request().resourceType();
        if (rt === "image") imgs.push(u);
        if (rt === "fetch" || rt === "xhr" || u.includes("/api/")) apis.push(u);
      }
    });
    try {
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 35_000 });
      if (resp && resp.status() >= 400) {
        console.log(`  HTTP ${resp.status()}`);
        await page.close();
        continue;
      }
      await sleep(3000);
    } catch { console.log("  Timeout"); }
    await page.close();

    // Show all honda-taiwan images
    const bikeImgs = imgs.filter(u => u.includes("honda-taiwan") && /\.(jpg|png|webp)/i.test(u));
    console.log(`  Honda-taiwan images (${bikeImgs.length}):`);
    bikeImgs.forEach(u => console.log(`    ${u.slice(0, 120)}`));
    console.log(`  API/XHR calls (${apis.length}):`);
    apis.slice(0, 5).forEach(u => console.log(`    ${u.slice(0, 120)}`));
    const seqs = detectSequences(imgs);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}  [${frames.join(",")}]`);
      }
    }
  }

  // Probe other targets
  console.log("\n=== Other sites ===");
  for (const { id, url } of OTHER_TARGETS) {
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
      const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
      if (resp && resp.status() >= 400) {
        console.log(`  HTTP ${resp.status()}`);
        await page.close();
        continue;
      }
      await sleep(1500);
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
        !/icon|logo|sprite|favicon|banner|social|btn|arrow/i.test(u) &&
        !u.includes("google") && !u.includes("facebook")
      );
      interesting.slice(0, 4).forEach(u => console.log(`    ${u.slice(0, 120)}`));
    }
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
