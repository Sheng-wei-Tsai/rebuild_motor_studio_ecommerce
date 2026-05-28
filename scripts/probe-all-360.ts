/**
 * Visit every official page for bikes with frames360=null.
 * Capture all image network requests, detect sequential numbered sets,
 * and probe extra CDN guesses (Yamaha, Honda, KYMCO, Vespa, Suzuki).
 *
 * Output: per-bike list of discovered 360-sequence base URLs + frame counts.
 */
import { chromium, type Page, type Response } from "playwright";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const TARGETS: { id: string; url: string; brand: string }[] = [
  // KYMCO
  { id: "kymco-dtx360",       url: "https://www.kymco.com.tw/motor/xciting-x350",   brand: "kymco" },
  { id: "kymco-like-125",     url: "https://www.kymco.com.tw/motor/like-euro-125",  brand: "kymco" },
  { id: "kymco-rts-r-165",    url: "https://www.kymco.com.tw/motor/rts-r-165",      brand: "kymco" },
  { id: "kymco-krv-moto-180", url: "https://www.kymco.com.tw/motor/krv-moto",       brand: "kymco" },
  // Yamaha
  { id: "yamaha-jog-125",     url: "https://www.yamaha-motor.com.tw/motor/motor_JOG", brand: "yamaha" },
  // Honda
  { id: "honda-pcx-125",      url: "https://moto.honda-taiwan.com.tw/motor/Detail/5e2a6e80-c7a6-4a83-be21-05c72d71a6ef", brand: "honda" },
  { id: "honda-adv350",       url: "https://moto.honda-taiwan.com.tw/motor/Detail/a3589a20-32e7-458f-bd49-3a366bd814ef", brand: "honda" },
  { id: "honda-forza350",     url: "https://moto.honda-taiwan.com.tw/motor/Detail/60cbbc93-98ce-43f8-987b-5e25f885c8fa", brand: "honda" },
  { id: "honda-cb300r",       url: "https://moto.honda-taiwan.com.tw/motor/Detail/4be3a99e-667c-4af7-a401-98a84182b0e8", brand: "honda" },
  { id: "honda-click125",     url: "https://moto.honda-taiwan.com.tw/motor/Detail/c8e5c977-8bc0-47e5-8c18-c2ef47e2a37a", brand: "honda" },
  // Suzuki
  { id: "suzuki-swish-125",   url: "https://www.suzukimotor.com.tw/product/swish-125/intro.html",     brand: "suzuki" },
  { id: "suzuki-gsx-s150",    url: "https://www.suzukimotor.com.tw/product/gixxer-250/intro.html",    brand: "suzuki" },
  { id: "suzuki-gsx-r150",    url: "https://www.suzukimotor.com.tw/product/gixxer-sf-250/intro.html", brand: "suzuki" },
  // SYM remaining
  { id: "sym-vivo-125",       url: "https://tw.sym-global.com/vivo125",     brand: "sym" },
  { id: "sym-ttlbt-508",      url: "https://tw.sym-global.com/ttl",         brand: "sym" },
  { id: "sym-legend-125",     url: "https://tw.sym-global.com/legend",      brand: "sym" },
  { id: "sym-wolf-125-new",   url: "https://tw.sym-global.com/wolf",        brand: "sym" },
  { id: "sym-krnbt-125",      url: "https://tw.sym-global.com/krnbt",       brand: "sym" },
  { id: "sym-jet-sr-125",     url: "https://tw.sym-global.com/jet-sr",      brand: "sym" },
  { id: "sym-z1-attila-125",  url: "https://tw.sym-global.com/z1-attila",   brand: "sym" },
  { id: "sym-e-woo",          url: "https://tw.sym-global.com/e-woo",       brand: "sym" },
  { id: "sym-adxtg-399",      url: "https://tw.sym-global.com/adxtg",       brand: "sym" },
  { id: "sym-maxsym-gt-399",  url: "https://tw.sym-global.com/maxsym-gt",   brand: "sym" },
  { id: "sym-cruisym-278",    url: "https://tw.sym-global.com/new-cruisym", brand: "sym" },
  // Vespa
  { id: "vespa-gts300-2025",  url: "https://www.vespa.com/tw_ZH/models/gts/gts-300-hpe/",           brand: "vespa" },
  { id: "vespa-sprint-150",   url: "https://www.vespa.com/tw_ZH/models/sprint/sprint-150/",         brand: "vespa" },
];

function detectSequences(urls: string[]): Map<string, number[]> {
  const groups = new Map<string, Set<number>>();
  for (const url of urls) {
    const m = url.match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))(\?.*)?$/i);
    if (!m) continue;
    const base = m[1];
    const n = parseInt(m[2], 10);
    if (n > 200) continue;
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

async function visitPage(page: Page, pageUrl: string, brand: string): Promise<string[]> {
  const urls: string[] = [];
  const seen = new Set<string>();

  page.on("response", (res: Response) => {
    if (res.request().resourceType() !== "image") return;
    const url = res.url().split("?")[0];
    if (!seen.has(url)) { seen.add(url); urls.push(res.url()); }
  });

  const headers: Record<string, string> = {
    "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8",
  };
  if (brand === "vespa") {
    headers["Accept"] = "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8";
    headers["Upgrade-Insecure-Requests"] = "1";
  }

  try {
    const resp = await page.goto(pageUrl, { waitUntil: "networkidle", timeout: 50_000 });
    const status = resp?.status() ?? 0;
    if (status >= 400) {
      console.log(`  HTTP ${status}`);
      return [];
    }
    await sleep(2000);
    // Scroll to trigger lazy loads
    await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight / 2); });
    await sleep(1500);
    await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); });
    await sleep(1500);
    await page.evaluate(() => { window.scrollTo(0, 0); });
    await sleep(1000);
  } catch (e) {
    console.log(`  ERR: ${e instanceof Error ? e.message.slice(0, 80) : e}`);
  }

  return urls;
}

async function probePath(url: string): Promise<number> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return 0;
    const buf = await res.arrayBuffer();
    return buf.byteLength > 5000 ? buf.byteLength : 0;
  } catch { return 0; }
}

// Extra CDN guesses per brand
async function extraProbes(id: string, brand: string): Promise<Map<string, number[]>> {
  const found = new Map<string, number[]>();

  if (brand === "kymco") {
    const model = id.replace("kymco-", "");
    const modelMaps: Record<string, string[]> = {
      "dtx360":       ["DTX360", "DTX 360", "Xciting X350", "XcitingX350", "DTX-360"],
      "like-125":     ["Like 125", "Like125", "Like Euro 125", "LIKE 125", "Like EuroV"],
      "rts-r-165":    ["RTS-R 165", "RTSR165", "RTS R 165", "RTSR", "RTS-R165"],
      "krv-moto-180": ["KRV Moto", "KRV Moto 180", "KRV-Moto", "KRV180"],
    };
    const cats = ["Standard", "Sport", "Adventure", "Like", "Maxi", "Racing"];
    const years = ["2024", "2023", "2022", "2025"];
    const colors = ["01-black", "01-gray", "01-white", "01-blue", "01-red", "01-green", "01-silver"];
    const base = "https://www.kymco.com.tw/storage/app/media/Motors";
    const models = modelMaps[model] ?? [model];
    for (const cat of cats) {
      for (const m of models) {
        for (const year of years) {
          for (const color of colors) {
            const url = `${base}/${cat}/${m}/${year}/showcase/${color}/1.png`;
            const sz = await probePath(url);
            if (sz > 5000) {
              const seqBase = `${base}/${cat}/${m}/${year}/showcase/${color}/`;
              const frames: number[] = [1];
              for (let n = 2; n <= 36; n++) {
                const s = await probePath(`${seqBase}${n}.png`);
                if (s > 5000) frames.push(n);
                else break;
              }
              console.log(`  KYMCO CDN found: ${seqBase} (${frames.length} frames)`);
              found.set(seqBase, frames);
              return found;
            }
          }
        }
      }
    }
  }

  if (brand === "yamaha") {
    // Yamaha Taiwan CDN patterns
    const yBases = [
      "https://www.yamaha-motor.com.tw/motor/",
      "https://static.yamaha-motor.com.tw/motor/",
    ];
    const yModels = ["jog125", "jog-125", "JOG125", "JOG-125"];
    for (const yBase of yBases) {
      for (const m of yModels) {
        for (const ext of [".webp", ".jpg", ".png"]) {
          const sz = await probePath(`${yBase}${m}/360/1${ext}`);
          if (sz > 5000) {
            console.log(`  Yamaha CDN hit: ${yBase}${m}/360/1${ext}`);
          }
        }
      }
    }
  }

  if (brand === "vespa") {
    // Try Vespa/Piaggio global CDN with various patterns
    const vBases = [
      "https://www.vespa.com/content/dam/vespa/",
      "https://media.piaggio.com/content/dam/",
      "https://assets.vespa.com/",
      "https://configurator.vespa.com/",
    ];
    for (const vb of vBases) {
      const sz = await probePath(`${vb}test.png`);
      if (sz > 0) console.log(`  Vespa CDN accessible: ${vb}`);
    }
  }

  return found;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8" },
    viewport: { width: 1440, height: 900 },
  });

  console.log("=== Official page crawl ===\n");

  for (const { id, url, brand } of TARGETS) {
    console.log(`\n[${id}]`);
    const page = await ctx.newPage();
    const imgUrls = await visitPage(page, url, brand);
    await page.close();

    console.log(`  total images: ${imgUrls.length}`);

    const seqs = detectSequences(imgUrls);
    if (seqs.size > 0) {
      for (const [base, frames] of seqs) {
        console.log(`  SEQ (${frames.length}f): ${base}`);
        console.log(`         frames: [${frames.join(",")}]`);
      }
    } else {
      // No sequences found in page load — try extra CDN probes
      console.log("  no sequences in page load — probing CDN...");
      const extra = await extraProbes(id, brand);
      if (extra.size > 0) {
        for (const [base, frames] of extra) {
          console.log(`  CDN SEQ (${frames.length}f): ${base}`);
        }
      } else {
        console.log("  [MISS] no 360° found");
      }
    }
  }

  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
