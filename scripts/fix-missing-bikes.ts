/**
 * Re-scrape all SYM bikes that have wrong static images (energy labels, torn edges).
 * Downloads from the /color/ subdirectory of the SYM CDN (clean side-view renders),
 * then applies rembg AI for proper alpha-matted edges.
 *
 * Bikes with broken 360° sequences are handled separately in data.ts (frames360: null).
 */
import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { execFileSync } from "child_process";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const STATIC_TARGETS = [
  // Torn edges (flood-fill artifacts) — re-download and rembg
  { id: "sym-maxsym-tl-508", url: "https://tw.sym-global.com/maxsymtl" },
  { id: "sym-woo-115",        url: "https://tw.sym-global.com/woo-115" },
  // Energy labels — need fresh /color/ download + rembg
  { id: "sym-cruisym-278",   url: "https://tw.sym-global.com/new-cruisym" },
  { id: "sym-ttlbt-508",     url: "https://tw.sym-global.com/ttl" },
  { id: "sym-legend-125",    url: "https://tw.sym-global.com/legend" },
  { id: "sym-wolf-125-new",  url: "https://tw.sym-global.com/wolf" },
  // Broken-360 bikes that also need a fresh static image
  { id: "sym-duke-125",      url: "https://tw.sym-global.com/duke125" },
  { id: "sym-adxtg-399",     url: "https://tw.sym-global.com/adxtg" },
  { id: "sym-maxsym-gt-399", url: "https://tw.sym-global.com/maxsym-gt" },
  { id: "sym-krnbt-125",     url: "https://tw.sym-global.com/krnbt" },
  { id: "sym-z1-attila-125", url: "https://tw.sym-global.com/z1-attila" },
  { id: "sym-e-woo",         url: "https://tw.sym-global.com/e-woo" },
];

async function downloadBuf(url: string, referer: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Referer: referer, Accept: "image/*,*/*;q=0.8" },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 15_000) return null;
    return buf;
  } catch {
    return null;
  }
}

function isEnergyLabelUrl(url: string): boolean {
  // Skip energy certification files (e.g. TL50W2.webp, FX12V7.webp, HJ11U3.webp)
  // which sit at the product-folder root with a 6-char model code pattern.
  if (/\/[A-Z]{2}\d{2}[A-Z]\d\.webp/i.test(url)) return true;
  // Spec/comparison tables
  if (/-table\.webp/i.test(url)) return true;
  // Table images with numeric names (Table-0.webp etc.)
  if (/\/Table-\d+\.webp/i.test(url)) return true;
  return false;
}

function isPreferredBikeUrl(url: string): boolean {
  return url.includes("/color/");
}

async function scrapeBikeImage(page: Page, pageUrl: string): Promise<string | null> {
  const captured: { url: string; size: number }[] = [];
  const seen = new Set<string>();

  page.on("response", async (res) => {
    if (res.request().resourceType() !== "image") return;
    const url = res.url();
    if (seen.has(url)) return;
    seen.add(url);
    if (isEnergyLabelUrl(url)) {
      console.log(`    [SKIP label] ${url.slice(0, 80)}`);
      return;
    }
    const cl = parseInt(res.headers()["content-length"] ?? "0", 10);
    if (cl > 15_000) captured.push({ url, size: cl });
  });

  try {
    const resp = await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 40_000 });
    if (!resp || resp.status() >= 400) {
      console.log(`  HTTP ${resp?.status() ?? "err"}`);
      return null;
    }
    await sleep(3500);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await sleep(1500);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1000);
  } catch (e) {
    console.log(`  ERR: ${e instanceof Error ? e.message : e}`);
  }

  const product = captured.filter(
    (c) =>
      !c.url.includes("/menu/") &&
      !c.url.includes("/footer/") &&
      !c.url.includes("/model_img/") &&
      !c.url.includes("amnet.tw") &&
      !c.url.includes("youtube.com") &&
      !c.url.endsWith(".svg"),
  );

  for (const { url, size } of product) {
    const tag = isPreferredBikeUrl(url) ? "★ " : "  ";
    console.log(`   ${tag}[${Math.round(size / 1024)}KB] ${url.slice(0, 100)}`);
  }

  // Prefer /color/ subdirectory images (clean side-view renders), then fall back to largest
  const preferred = product.filter((c) => isPreferredBikeUrl(c.url));
  const pool = preferred.length ? preferred : product;
  return pool.sort((a, b) => b.size - a.size)[0]?.url ?? null;
}

const REMBG_SCRIPT = join(process.cwd(), "scripts", "rembg_one.py");

function rembgProcess(imagePath: string): void {
  try {
    execFileSync("python3", [REMBG_SCRIPT, imagePath], { stdio: "inherit" });
  } catch (e) {
    console.log(`  rembg error on ${imagePath}: ${e}`);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" },
    viewport: { width: 1280, height: 900 },
  });

  for (const { id, url } of STATIC_TARGETS) {
    console.log(`\n[${id}] ${url}`);
    const page = await ctx.newPage();
    const imgUrl = await scrapeBikeImage(page, url);
    await page.close();

    if (!imgUrl) {
      console.log("  no bike image found");
      continue;
    }

    const dir = join(PUBLIC_BIKES, id);
    mkdirSync(dir, { recursive: true });
    const dest = join(dir, "main.webp");
    console.log(`  downloading: ${imgUrl.slice(0, 100)}`);
    const buf = await downloadBuf(imgUrl, url);
    if (!buf) {
      console.log("  download failed");
      continue;
    }
    writeFileSync(dest, buf);
    console.log(`  saved ${Math.round(buf.length / 1024)}KB`);

    console.log("  removing background (rembg u2net)...");
    rembgProcess(dest);
    await sleep(300);
  }

  await browser.close();
  console.log("\nDone.");
}

main().catch((e) => { console.error(e); process.exit(1); });
