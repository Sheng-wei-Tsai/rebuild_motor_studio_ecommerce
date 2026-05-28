/**
 * Visit each static-only bike's product page via Playwright, intercept all image
 * network requests, and identify any sequential numbered CDN images that could be
 * 360° rotation frames. Also probes known SYM CDN path variations more aggressively.
 */
import { chromium, type Page } from "playwright";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { execFileSync } from "child_process";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const REMBG_SCRIPT = join(process.cwd(), "scripts", "rembg_one.py");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// All SYM bikes still needing 360 frames
const TARGETS: { id: string; pageUrl: string; extraBases?: string[] }[] = [
  { id: "sym-maxsym-tl-508", pageUrl: "https://tw.sym-global.com/maxsymtl",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/over250/maxsymTL508/360/",
      "https://tw.sym-global.com/storage/system/product/over250/maxsymTL508/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/MaxsymTL/360/",
      "https://tw.sym-global.com/storage/system/product/over250/MaxsymTL/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/maxsym-tl/360/",
    ],
  },
  { id: "sym-woo-115", pageUrl: "https://tw.sym-global.com/woo-115",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/100cc-125cc/woo115/360/",
      "https://tw.sym-global.com/storage/system/product/100cc-125cc/woo115/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/100cc-125cc/woo115/2026Data/360/",
      "https://tw.sym-global.com/storage/system/product/100cc-125cc/WOO115/360/",
    ],
  },
  { id: "sym-vivo-125", pageUrl: "https://tw.sym-global.com/vivo125",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/vivo/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/vivo/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/vivo/2024Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/VIVO/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/vivo125/360/",
    ],
  },
  { id: "sym-cruisym-278", pageUrl: "https://tw.sym-global.com/new-cruisym",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/over250/2026-cruisym/360/",
      "https://tw.sym-global.com/storage/system/product/over250/cruisym/360/",
      "https://tw.sym-global.com/storage/system/product/over250/cruisym278/360/",
      "https://tw.sym-global.com/storage/system/product/over250/CRUiSYM/360/",
      "https://tw.sym-global.com/storage/system/product/over250/CRUISYM/360/",
    ],
  },
  { id: "sym-adxtg-399", pageUrl: "https://tw.sym-global.com/adxtg",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/over250/ADXTG/Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/ADXTG/360/",
      "https://tw.sym-global.com/storage/system/product/over250/ADXTG/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/adxtg/360/",
      "https://tw.sym-global.com/storage/system/product/over250/adxtg399/360/",
    ],
  },
  { id: "sym-maxsym-gt-399", pageUrl: "https://tw.sym-global.com/maxsym-gt",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/over250/MaxsymGT/Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/MaxsymGT/360/",
      "https://tw.sym-global.com/storage/system/product/over250/MaxsymGT/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/maxsymGT/360/",
      "https://tw.sym-global.com/storage/system/product/over250/maxsym-gt/360/",
    ],
  },
  { id: "sym-ttlbt-508", pageUrl: "https://tw.sym-global.com/ttl",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/over250/TTLBT/Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/TTLBT/360/",
      "https://tw.sym-global.com/storage/system/product/over250/TTLBT/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/ttlbt/360/",
      "https://tw.sym-global.com/storage/system/product/over250/TTL/360/",
    ],
  },
  { id: "sym-krnbt-125", pageUrl: "https://tw.sym-global.com/krnbt",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/KRN/2026Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/KRN/2024Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/KRN/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/KRNBT/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/krn/360/",
    ],
  },
  { id: "sym-jet-sr-125", pageUrl: "https://tw.sym-global.com/jet-sr",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/jet-sr/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/jet-sr/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/jet-sr/2026Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/jetsr/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/JetSR/360/",
    ],
  },
  { id: "sym-z1-attila-125", pageUrl: "https://tw.sym-global.com/z1-attila",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/z1-attila/2025/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/z1-attila/2022/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/z1-attila/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/z1attila/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/Z1Attila/360/",
    ],
  },
  { id: "sym-e-woo", pageUrl: "https://tw.sym-global.com/e-woo",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/e-scooter/e-woo/360/",
      "https://tw.sym-global.com/storage/system/product/e-scooter/ewoo/360/",
      "https://tw.sym-global.com/storage/system/product/e-scooter/E-Woo/360/",
    ],
  },
  { id: "sym-legend-125", pageUrl: "https://tw.sym-global.com/legend",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/legend/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/legend/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/classic/legend/360/",
    ],
  },
  { id: "sym-wolf-125-new", pageUrl: "https://tw.sym-global.com/wolf",
    extraBases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/wolf/360/",
      "https://tw.sym-global.com/storage/system/product/classic/wolf/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/wolf125/360/",
    ],
  },
  // KYMCO
  { id: "kymco-ak550-2024", pageUrl: "https://www.kymco.com.tw/motor/ak-premium",
    extraBases: [
      "https://cdn.kymco.com.tw/images/motor/ak-premium/360/",
      "https://www.kymco.com.tw/images/motor/ak-premium/360/",
      "https://img.kymco.com.tw/motor/ak550/360/",
    ],
  },
  { id: "kymco-dtx360", pageUrl: "https://www.kymco.com.tw/motor/dtx360",
    extraBases: [
      "https://cdn.kymco.com.tw/images/motor/dtx360/360/",
      "https://www.kymco.com.tw/images/motor/dtx360/360/",
    ],
  },
  { id: "kymco-like-125", pageUrl: "https://www.kymco.com.tw/motor/like-125",
    extraBases: [
      "https://cdn.kymco.com.tw/images/motor/like125/360/",
      "https://www.kymco.com.tw/images/motor/like-125/360/",
    ],
  },
];

const EXTENSIONS = [".webp", ".jpg", ".png", ".jpeg"];
const MAX_FRAMES = 48;
const MISS_LIMIT = 4;

async function probeFrame(base: string, idx: number): Promise<Buffer | null> {
  for (const ext of EXTENSIONS) {
    for (const name of [`${idx}`, `${String(idx).padStart(2, "0")}`, `${String(idx).padStart(3, "0")}`]) {
      const url = `${base}${name}${ext}`;
      try {
        const res = await fetch(url, {
          headers: { "User-Agent": UA, Referer: "https://tw.sym-global.com/" },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length > 8_000) {
            console.log(`    [${idx}] ${Math.round(buf.length / 1024)}KB ${url.slice(url.lastIndexOf("/") + 1)}`);
            return buf;
          }
        }
      } catch {
        // skip
      }
    }
  }
  return null;
}

async function probeBase(base: string): Promise<Buffer[]> {
  const frames: Buffer[] = [];
  let misses = 0;
  let startIdx = -1;

  for (const start of [0, 1, 2]) {
    const first = await probeFrame(base, start);
    if (first) {
      startIdx = start;
      frames.push(first);
      break;
    }
  }

  if (startIdx === -1) return [];

  for (let i = startIdx + 1; i < MAX_FRAMES; i++) {
    const buf = await probeFrame(base, i);
    if (buf) {
      frames.push(buf);
      misses = 0;
    } else {
      misses++;
      if (misses >= MISS_LIMIT) break;
    }
  }

  return frames;
}

// Extract all CDN image URLs from a live page via Playwright
async function capturePageImages(page: Page, pageUrl: string): Promise<string[]> {
  const urls: string[] = [];
  const seen = new Set<string>();

  page.on("response", async (res) => {
    if (res.request().resourceType() !== "image") return;
    const url = res.url();
    if (seen.has(url)) return;
    seen.add(url);
    const cl = parseInt(res.headers()["content-length"] ?? "0", 10);
    if (cl > 5_000) urls.push(url);
  });

  try {
    await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 40_000 });
    await sleep(3000);
    // Scroll to trigger lazy loading
    for (let y = 0; y <= 5000; y += 600) {
      await page.evaluate((scrollY) => window.scrollTo(0, scrollY), y);
      await sleep(400);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(1000);
  } catch (e) {
    console.log(`  page ERR: ${e instanceof Error ? e.message : e}`);
  }

  return urls;
}

// Given captured URLs, detect sequential numbered groups that could be 360 frames
function detectSequences(urls: string[]): Map<string, number[]> {
  // Group by base path (everything before the trailing number+ext)
  const groups = new Map<string, Set<number>>();

  for (const url of urls) {
    const m = url.match(/^(.*\/)(\d+)(\.(?:webp|jpg|png|jpeg))$/i);
    if (!m) continue;
    const base = m[1];
    const num = parseInt(m[2], 10);
    if (!groups.has(base)) groups.set(base, new Set());
    groups.get(base)!.add(num);
  }

  const sequences = new Map<string, number[]>();
  for (const [base, nums] of groups) {
    const sorted = Array.from(nums).sort((a, b) => a - b);
    if (sorted.length >= 4) {
      sequences.set(base, sorted);
    }
  }
  return sequences;
}

function rembgProcess(imagePath: string): void {
  try {
    execFileSync("python3", [REMBG_SCRIPT, imagePath], { stdio: "inherit" });
  } catch (e) {
    console.log(`  rembg ERR: ${e}`);
  }
}

async function downloadBuf(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Referer: "https://tw.sym-global.com/" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 8_000 ? buf : null;
  } catch {
    return null;
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: UA,
    extraHTTPHeaders: { "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8" },
    viewport: { width: 1280, height: 900 },
  });

  const results: { id: string; count: number }[] = [];

  for (const { id, pageUrl, extraBases = [] } of TARGETS) {
    console.log(`\n[${id}] ${pageUrl}`);

    // Check if 360 frames already exist
    const existingDir = join(PUBLIC_BIKES, id, "360");
    if (existsSync(existingDir)) {
      const existing = require("fs").readdirSync(existingDir).filter((f: string) => f.endsWith(".webp"));
      if (existing.length >= 4) {
        console.log(`  already has ${existing.length} frames — skip`);
        results.push({ id, count: existing.length });
        continue;
      }
    }

    let frames: Buffer[] = [];

    // 1. Probe known extra CDN bases
    for (const base of extraBases) {
      if (frames.length >= 4) break;
      console.log(`  probe: ${base.slice(50)}`);
      const found = await probeBase(base);
      if (found.length >= 4) {
        frames = found;
        console.log(`  found ${found.length} frames`);
        break;
      } else if (found.length > 0) {
        console.log(`  only ${found.length} frames`);
      }
    }

    // 2. Visit page, capture all image URLs, detect sequences
    if (frames.length < 4) {
      console.log(`  visiting page to capture images...`);
      const page = await ctx.newPage();
      const captured = await capturePageImages(page, pageUrl);
      await page.close();

      console.log(`  captured ${captured.length} image URLs`);

      // Log all CDN URLs with numbers for inspection
      const numbered = captured.filter((u) => /\/\d+\.(webp|jpg|png)/i.test(u));
      if (numbered.length > 0) {
        console.log(`  numbered CDN images:`);
        for (const u of numbered.slice(0, 20)) console.log(`    ${u.slice(0, 120)}`);
      }

      // Detect sequences
      const seqs = detectSequences(captured);
      if (seqs.size > 0) {
        console.log(`  detected sequences:`);
        for (const [base, nums] of seqs) {
          console.log(`    ${base} [${nums.join(",")}]`);
        }

        // Try to download the largest sequence
        let bestBase = "";
        let bestNums: number[] = [];
        for (const [base, nums] of seqs) {
          if (nums.length > bestNums.length) {
            bestBase = base;
            bestNums = nums;
          }
        }

        if (bestBase && bestNums.length >= 4) {
          // Figure out the extension from captured URLs
          const sampleUrl = captured.find((u) => u.startsWith(bestBase) && /\/\d+\.(webp|jpg|png)/i.test(u));
          const ext = sampleUrl ? sampleUrl.match(/(\.(webp|jpg|png|jpeg))$/i)?.[1] ?? ".webp" : ".webp";

          console.log(`  downloading ${bestNums.length} frames from page-captured sequence...`);
          for (const num of bestNums) {
            const url = `${bestBase}${num}${ext}`;
            const buf = await downloadBuf(url);
            if (buf) frames.push(buf);
          }
          console.log(`  downloaded ${frames.length} frames`);
        }
      }

      // Also try to extract base paths from captured URLs and probe their /360/ subfolder
      if (frames.length < 4) {
        const cdnBases = new Set<string>();
        for (const u of captured) {
          const m = u.match(/^(https:\/\/[^/]+\/storage\/system\/product\/[^/]+\/[^/]+\/)/);
          if (m) cdnBases.add(m[1]);
        }
        for (const cdnBase of cdnBases) {
          if (frames.length >= 4) break;
          const testBase = `${cdnBase}360/`;
          console.log(`  probing discovered path: ${testBase.slice(50)}`);
          const found = await probeBase(testBase);
          if (found.length >= 4) {
            frames = found;
            console.log(`  found ${found.length} frames`);
            break;
          }
        }
      }
    }

    if (frames.length < 4) {
      console.log(`  [SKIP] only ${frames.length} frames found`);
      results.push({ id, count: 0 });
      continue;
    }

    // Save frames
    const dir = join(PUBLIC_BIKES, id, "360");
    mkdirSync(dir, { recursive: true });
    for (let i = 0; i < frames.length; i++) {
      writeFileSync(join(dir, `${i}.webp`), frames[i]);
    }
    console.log(`  saved ${frames.length} frames`);

    // Apply rembg
    console.log(`  running rembg on ${frames.length} frames...`);
    for (let i = 0; i < frames.length; i++) {
      process.stdout.write(`    frame ${i}... `);
      rembgProcess(join(dir, `${i}.webp`));
    }

    results.push({ id, count: frames.length });
  }

  await browser.close();

  // Print data.ts snippets
  console.log("\n\n=== data.ts snippets ===\n");
  for (const { id, count } of results) {
    if (count >= 4) {
      const arr = Array.from({ length: count }, (_, i) => i);
      console.log(`${id}: frames360: [${arr.join(",")}].map(i => \`/bikes/${id}/360/\${i}.webp\`),`);
    } else {
      console.log(`${id}: frames360: null  // not found`);
    }
  }
  console.log("\nDone.");
}

main().catch((e) => { console.error(e); process.exit(1); });
