/**
 * Download clean product renders for Suzuki (5 bikes) and Vespa (4 bikes).
 * For each bike: visit official page → capture image responses → filter lifestyle
 * photos → download best candidate → check alpha → if RGBA ≥3% semi save directly,
 * else run rembg → save as main.webp.
 *
 * Uses execFileSync (not exec) to avoid shell injection.
 */
import { chromium, type Page, type Response } from "playwright";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { execFileSync } from "child_process";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const REMBG_SCRIPT = join(process.cwd(), "scripts", "rembg_one.py");
const CHECK_ALPHA_SCRIPT = join(process.cwd(), "scripts", "check_alpha.py");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TARGETS: { id: string; url: string; brand: "suzuki" | "vespa" }[] = [
  { id: "suzuki-swish-125",        url: "https://www.suzukimotor.com.tw/product/swish-125/intro.html",     brand: "suzuki" },
  { id: "suzuki-address110",        url: "https://www.suzukimotor.com.tw/product/nex-125_22/intro.html",    brand: "suzuki" },
  { id: "suzuki-gsx-s150",          url: "https://www.suzukimotor.com.tw/product/gixxer-250/intro.html",   brand: "suzuki" },
  { id: "suzuki-gsx-r150",          url: "https://www.suzukimotor.com.tw/product/gixxer-sf-250/intro.html", brand: "suzuki" },
  { id: "suzuki-burgman-street-125", url: "https://www.suzukimotor.com.tw/product/Saluto-125/intro.html",   brand: "suzuki" },
  { id: "vespa-gts300-2025",        url: "https://www.vespa.com/tw_ZH/models/gts/gts-300-hpe/",            brand: "vespa" },
  { id: "vespa-sprint-150",         url: "https://www.vespa.com/tw_ZH/models/sprint/sprint-150/",          brand: "vespa" },
  { id: "vespa-primavera-150",      url: "https://www.vespa.com/tw_ZH/models/primavera/primavera-150/",    brand: "vespa" },
  { id: "vespa-gts-supersport-300", url: "https://www.vespa.com/tw_ZH/models/gts/gts-supersport-300-hpe/", brand: "vespa" },
];

// Returns true if URL looks like a lifestyle/campaign photo rather than a product render.
function isLifestyle(url: string): boolean {
  const lower = url.toLowerCase();
  if (/\/(campaign|banner|news|slider|top-img|gallery|lifestyle|bg|background|hero)\//i.test(url)) return true;
  if (/-(campaign|banner|lifestyle|hero|bg)\./i.test(url)) return true;
  if (lower.includes("youtube") || lower.includes("facebook") || lower.endsWith(".svg")) return true;
  return false;
}

// Returns true if URL suggests a clean product render.
function isProductRender(url: string, brand: "suzuki" | "vespa"): boolean {
  if (brand === "suzuki") {
    // suzukimotor.com.tw product CDN paths
    if (/\/products?\//i.test(url) && /\.(png|webp)$/i.test(url)) return true;
    if (/\/product_img\//i.test(url) && url.match(/\.(png|webp)$/i)) return true;
  }
  if (brand === "vespa") {
    // vespa.com CDN — product catalog renders are in /media/catalog/product/
    if (/\/media\/catalog\/product\//i.test(url)) return true;
    if (/\/(models|configurator)\//i.test(url) && /\.(png|webp)$/i.test(url)) return true;
  }
  return false;
}

async function captureImages(page: Page, pageUrl: string, brand: "suzuki" | "vespa"): Promise<{ url: string; size: number }[]> {
  const captured: { url: string; size: number }[] = [];
  const seen = new Set<string>();

  page.on("response", async (res: Response) => {
    if (res.request().resourceType() !== "image") return;
    const url = res.url();
    if (seen.has(url)) return;
    seen.add(url);
    if (isLifestyle(url)) {
      console.log(`    [skip-lifestyle] ${url.slice(0, 90)}`);
      return;
    }
    const cl = parseInt(res.headers()["content-length"] ?? "0", 10);
    if (cl > 20_000) {
      const tag = isProductRender(url, brand) ? "★" : " ";
      console.log(`   ${tag} [${Math.round(cl / 1024)}KB] ${url.slice(0, 100)}`);
      captured.push({ url, size: cl });
    }
  });

  try {
    const resp = await page.goto(pageUrl, { waitUntil: "networkidle", timeout: 45_000 });
    if (!resp || resp.status() >= 400) {
      console.log(`  HTTP ${resp?.status() ?? "err"}`);
      return [];
    }
    await sleep(2000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await sleep(1500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1000);
  } catch (e) {
    console.log(`  ERR: ${e instanceof Error ? e.message : String(e)}`);
  }

  return captured;
}

function pickBest(candidates: { url: string; size: number }[], brand: "suzuki" | "vespa"): string | null {
  if (!candidates.length) return null;

  const preferred = candidates.filter((c) => isProductRender(c.url, brand));
  const pool = preferred.length ? preferred : candidates;

  // Sort: prefer PNG/WEBP over JPG, then by size descending
  pool.sort((a, b) => {
    const aIsPng = /\.(png|webp)$/i.test(a.url) ? 1 : 0;
    const bIsPng = /\.(png|webp)$/i.test(b.url) ? 1 : 0;
    if (aIsPng !== bIsPng) return bIsPng - aIsPng;
    return b.size - a.size;
  });

  return pool[0]?.url ?? null;
}

async function download(url: string, referer: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Referer: referer, Accept: "image/*,*/*;q=0.8" },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 20_000) return null;
    return buf;
  } catch {
    return null;
  }
}

function checkAlpha(imagePath: string): { semi: number; opaque: number } | null {
  try {
    const out = execFileSync("python3", [CHECK_ALPHA_SCRIPT, imagePath], { encoding: "utf8" });
    const m = out.match(/semi=([\d.]+)%.*opaque=([\d.]+)%/);
    if (!m) return null;
    return { semi: parseFloat(m[1]), opaque: parseFloat(m[2]) };
  } catch {
    return null;
  }
}

function rembg(imagePath: string): void {
  try {
    execFileSync("python3", [REMBG_SCRIPT, imagePath], { stdio: "inherit" });
  } catch (e) {
    console.log(`  rembg error: ${e}`);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8" },
    viewport: { width: 1440, height: 900 },
  });

  for (const { id, url, brand } of TARGETS) {
    console.log(`\n[${id}]  ${url}`);
    const page = await ctx.newPage();
    const candidates = await captureImages(page, url, brand);
    await page.close();

    const imgUrl = pickBest(candidates, brand);
    if (!imgUrl) {
      console.log("  no suitable image found — skipping");
      continue;
    }
    console.log(`  → picked: ${imgUrl.slice(0, 110)}`);

    const buf = await download(imgUrl, url);
    if (!buf) {
      console.log("  download failed");
      continue;
    }
    console.log(`  downloaded ${Math.round(buf.length / 1024)}KB`);

    const dir = join(PUBLIC_BIKES, id);
    mkdirSync(dir, { recursive: true });

    // Save raw for alpha check
    const rawPath = join(dir, "_raw_tmp.bin");
    writeFileSync(rawPath, buf);

    // Temporarily write as webp-named file so check_alpha and rembg work on it
    const dest = join(dir, "main.webp");
    writeFileSync(dest, buf);

    const alpha = checkAlpha(dest);
    console.log(`  alpha: semi=${alpha?.semi ?? "?"}%  opaque=${alpha?.opaque ?? "?"}%`);

    if (alpha && alpha.semi >= 3 && alpha.opaque < 70) {
      console.log("  already has quality transparency — saving directly");
      // Already written as webp, done
    } else {
      console.log("  applying rembg u2net...");
      rembg(dest);
      const after = checkAlpha(dest);
      console.log(`  after rembg: semi=${after?.semi ?? "?"}%  opaque=${after?.opaque ?? "?"}%`);
    }

    // Clean up raw tmp
    try { execFileSync("rm", [rawPath]); } catch { /* ignore */ }

    console.log(`  done → ${dest}`);
    await sleep(300);
  }

  await browser.close();
  console.log("\nDone.");
}

main().catch((e) => { console.error(e); process.exit(1); });
