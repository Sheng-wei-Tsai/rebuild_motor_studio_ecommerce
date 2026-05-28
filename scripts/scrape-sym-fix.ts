/**
 * Fix main images for original SYM bikes that have corrupt/tiny main.webp
 * Also tries to find sym-woo-115.
 */
import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const TARGETS = [
  { id: "sym-mmbcu-125",     url: "https://tw.sym-global.com/mmbcu" },
  { id: "sym-drgbt-158",     url: "https://tw.sym-global.com/drgbt2" },
  { id: "sym-jet-sl-158",    url: "https://tw.sym-global.com/jet158" },
  { id: "sym-4mica-150",     url: "https://tw.sym-global.com/4mica150" },
  { id: "sym-fiddle-dx",     url: "https://tw.sym-global.com/fiddle-dx" },
  { id: "sym-jet14-125",     url: "https://tw.sym-global.com/jetsl" },
  { id: "sym-maxsym-tl-508", url: "https://tw.sym-global.com/maxsymtl" },
  { id: "sym-woo-115",       url: "https://tw.sym-global.com/woo" },
];

async function downloadFile(url: string, dest: string, referer: string): Promise<boolean> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Referer: referer, Accept: "image/*,*/*;q=0.8" } });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 10000) return false;
    writeFileSync(dest, buf);
    console.log(`    ✓ ${Math.round(buf.length / 1024)}KB saved`);
    return true;
  } catch (e) {
    console.log(`    ERR: ${e instanceof Error ? e.message : e}`);
    return false;
  }
}

async function scrapeMain(page: Page, pageUrl: string): Promise<string | null> {
  const captured: { url: string; size: number }[] = [];
  const seen = new Set<string>();

  page.on("response", async (res) => {
    if (res.request().resourceType() !== "image") return;
    const url = res.url();
    if (seen.has(url)) return;
    seen.add(url);
    const cl = parseInt(res.headers()["content-length"] ?? "0", 10);
    if (cl > 10000) captured.push({ url, size: cl });
  });

  try {
    const resp = await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 35_000 });
    if (!resp || resp.status() >= 400) { console.log(`  ✗ HTTP ${resp?.status() ?? "?"}`); return null; }
    await sleep(3000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(2000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1000);
  } catch (e) {
    console.log(`  ERROR: ${e instanceof Error ? e.message : e}`);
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
    console.log(`    [${Math.round(size / 1024)}KB] ${url.slice(0, 100)}`);
  }

  return product.sort((a, b) => b.size - a.size)[0]?.url ?? null;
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
    const mainUrl = await scrapeMain(page, url);
    await page.close();

    if (mainUrl) {
      const dir = join(PUBLIC_BIKES, id);
      mkdirSync(dir, { recursive: true });
      await downloadFile(mainUrl, join(dir, "main.webp"), url);
    } else {
      console.log("  no image found");
    }
    await sleep(1000);
  }

  await browser.close();
  console.log("\nDone.");
}

main().catch((e) => { console.error(e); process.exit(1); });
