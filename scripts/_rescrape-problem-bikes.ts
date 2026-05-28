/**
 * Rescrape 4 problem bikes:
 * - sym-cruisym-278: still showing energy label
 * - sym-maxsym-tl-508: torn edges (1% semi)
 * - sym-vivo-125: flat/hard edges
 * - sym-woo-115: flat/hard edges
 */
import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { execFileSync } from "child_process";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const REMBG_SCRIPT = join(process.cwd(), "scripts", "rembg_one.py");
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const TARGETS = [
  { id: "sym-cruisym-278",   url: "https://tw.sym-global.com/new-cruisym" },
  { id: "sym-maxsym-tl-508", url: "https://tw.sym-global.com/maxsymtl" },
  { id: "sym-vivo-125",      url: "https://tw.sym-global.com/vivo125" },
  { id: "sym-woo-115",       url: "https://tw.sym-global.com/woo-115" },
];

function isEnergyLabel(url: string): boolean {
  // 6-char product codes at CDN root
  if (/\/[A-Z]{2,3}\d{2}[A-Z]\d+\.webp/i.test(url)) return true;
  // Table/comparison images
  if (/[/-]table[-_\d]*\.webp/i.test(url)) return true;
  if (/\/Table-\d+\.webp/i.test(url)) return true;
  // Energy rating chart keywords
  if (/energy|能源效率|efficiency/i.test(url)) return true;
  return false;
}

async function scrape(page: Page, pageUrl: string): Promise<string | null> {
  const captured: { url: string; size: number }[] = [];
  const seen = new Set<string>();

  page.on("response", async (res) => {
    if (res.request().resourceType() !== "image") return;
    const url = res.url();
    if (seen.has(url)) return;
    seen.add(url);
    if (isEnergyLabel(url)) {
      console.log(`    [SKIP energy] ${url.slice(url.lastIndexOf("/") + 1)}`);
      return;
    }
    const cl = parseInt(res.headers()["content-length"] ?? "0", 10);
    if (cl > 20_000) captured.push({ url, size: cl });
  });

  try {
    await page.goto(pageUrl, { waitUntil: "networkidle", timeout: 40_000 });
    await sleep(2000);
    for (let y = 0; y <= 6000; y += 600) {
      await page.evaluate((sy: number) => window.scrollTo(0, sy), y);
      await sleep(300);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1000);
  } catch (e) {
    console.log(`  err: ${e instanceof Error ? e.message : e}`);
  }

  const product = captured.filter(
    (c) =>
      !c.url.includes("/menu/") &&
      !c.url.includes("/footer/") &&
      !c.url.includes("/model_img/") &&
      !c.url.includes("amnet.tw") &&
      !c.url.includes("youtube.com") &&
      !c.url.endsWith(".svg") &&
      !c.url.endsWith(".gif"),
  );

  console.log(`  captured ${product.length} product images:`);
  for (const { url, size } of product) {
    const tag = url.includes("/color/") ? "★COLOR" : "  ";
    console.log(`    [${Math.round(size / 1024)}KB] ${tag} ${url.slice(0, 110)}`);
  }

  // Prefer /color/ folder first
  const colorImages = product.filter((c) => c.url.toLowerCase().includes("/color/"));
  const pool = colorImages.length > 0 ? colorImages : product;
  const best = pool.sort((a, b) => b.size - a.size)[0];
  return best?.url ?? null;
}

async function downloadBuf(url: string, referer: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Referer: referer, Accept: "image/*" },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 20_000 ? buf : null;
  } catch {
    return null;
  }
}

function rembg(path: string) {
  try {
    execFileSync("python3", [REMBG_SCRIPT, path], { stdio: "inherit" });
  } catch (e) {
    console.log(`  rembg ERR: ${e}`);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" },
    viewport: { width: 1280, height: 900 },
  });

  for (const { id, url } of TARGETS) {
    console.log(`\n[${id}] ${url}`);
    const page = await ctx.newPage();
    const imgUrl = await scrape(page, url);
    await page.close();

    if (!imgUrl) { console.log("  no image found"); continue; }

    console.log(`  CHOSEN: ${imgUrl.slice(0, 110)}`);
    const buf = await downloadBuf(imgUrl, url);
    if (!buf) { console.log("  download failed"); continue; }

    const dir = join(PUBLIC_BIKES, id);
    mkdirSync(dir, { recursive: true });
    const dest = join(dir, "main.webp");
    writeFileSync(dest, buf);
    console.log(`  saved ${Math.round(buf.length / 1024)}KB`);

    console.log(`  rembg...`);
    rembg(dest);
  }

  await browser.close();
  console.log("\nDone.");
}

main().catch((e) => { console.error(e); process.exit(1); });
