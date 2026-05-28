/**
 * Probe SYM CDN /360/ subfolders for each bike, download all frames,
 * run rembg for transparent silhouettes, then print data.ts frames360 snippets.
 *
 * Strategy: probe frame indices 0..35 (stopping after 3 consecutive 404s).
 * SYM uses both 0-based and 1-based numbering, so start at 0 and try both.
 */
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { execFileSync } from "child_process";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const REMBG_SCRIPT = join(process.cwd(), "scripts", "rembg_one.py");

const TARGETS: { id: string; bases: string[]; pageUrl: string }[] = [
  {
    id: "sym-maxsym-tl-508",
    bases: ["https://tw.sym-global.com/storage/system/product/over250/maxsymTL508/360/"],
    pageUrl: "https://tw.sym-global.com/maxsymtl",
  },
  {
    id: "sym-woo-115",
    bases: [
      "https://tw.sym-global.com/storage/system/product/100cc-125cc/woo115/2024Data/360/",
      "https://tw.sym-global.com/storage/system/product/100cc-125cc/woo115/2023Data/360/",
    ],
    pageUrl: "https://tw.sym-global.com/woo-115",
  },
  {
    id: "sym-vivo-125",
    bases: ["https://tw.sym-global.com/storage/system/product/125cc-150cc/vivo/2026Data/360/"],
    pageUrl: "https://tw.sym-global.com/vivo125",
  },
  {
    id: "sym-duke-125",
    bases: ["https://tw.sym-global.com/storage/system/product/125cc-150cc/duke/2026Data/360/"],
    pageUrl: "https://tw.sym-global.com/duke125",
  },
  {
    id: "sym-cruisym-278",
    bases: ["https://tw.sym-global.com/storage/system/product/over250/2026-cruisym/360/"],
    pageUrl: "https://tw.sym-global.com/new-cruisym",
  },
  {
    id: "sym-ttlbt-508",
    bases: [
      "https://tw.sym-global.com/storage/system/product/over250/TTLBT/Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/TTLBT/360/",
    ],
    pageUrl: "https://tw.sym-global.com/ttl",
  },
  {
    id: "sym-adxtg-399",
    bases: [
      "https://tw.sym-global.com/storage/system/product/over250/ADXTG/Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/ADXTG/360/",
    ],
    pageUrl: "https://tw.sym-global.com/adxtg",
  },
  {
    id: "sym-maxsym-gt-399",
    bases: [
      "https://tw.sym-global.com/storage/system/product/over250/MaxsymGT/Data/360/",
      "https://tw.sym-global.com/storage/system/product/over250/MaxsymGT/360/",
    ],
    pageUrl: "https://tw.sym-global.com/maxsym-gt",
  },
  {
    id: "sym-krnbt-125",
    bases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/KRN/2026Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/KRN/2024Data/360/",
    ],
    pageUrl: "https://tw.sym-global.com/krnbt",
  },
  {
    id: "sym-z1-attila-125",
    bases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/z1-attila/2025/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/z1-attila/2022/360/",
    ],
    pageUrl: "https://tw.sym-global.com/z1-attila",
  },
  {
    id: "sym-e-woo",
    bases: ["https://tw.sym-global.com/storage/system/product/e-scooter/e-woo/360/"],
    pageUrl: "https://tw.sym-global.com/e-woo",
  },
  {
    id: "sym-jet-sr-125",
    bases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/jet-sr/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/jet-sr/360/",
    ],
    pageUrl: "https://tw.sym-global.com/jet-sr",
  },
  {
    id: "sym-clbcu-125",
    bases: [
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/clbcu/2025Data/360/",
      "https://tw.sym-global.com/storage/system/product/125cc-150cc/clbcu/360/",
    ],
    pageUrl: "https://tw.sym-global.com/clbcu",
  },
];

const EXTENSIONS = [".webp", ".jpg", ".png"];
const MAX_FRAMES = 36;
const MISS_LIMIT = 3;

async function probeFrame(base: string, idx: number): Promise<Buffer | null> {
  for (const ext of EXTENSIONS) {
    const url = `${base}${idx}${ext}`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Referer: "https://tw.sym-global.com/" },
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 10_000) {
          console.log(`    [${idx}] ${Math.round(buf.length / 1024)}KB ${url.slice(url.lastIndexOf("/") + 1)}`);
          return buf;
        }
      }
    } catch {
      // skip
    }
  }
  return null;
}

async function probeBase(base: string): Promise<{ frames: Buffer[]; startIdx: number }> {
  const frames: Buffer[] = [];
  let misses = 0;
  let startIdx = -1;

  // Try 0-based first, then 1-based if 0 fails
  const tryStarts = [0, 1];

  for (const start of tryStarts) {
    const first = await probeFrame(base, start);
    if (first) {
      startIdx = start;
      frames.push(first);
      break;
    }
  }

  if (startIdx === -1) return { frames: [], startIdx: 0 };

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

  return { frames, startIdx };
}

function rembgProcess(imagePath: string): void {
  try {
    execFileSync("python3", [REMBG_SCRIPT, imagePath], { stdio: "inherit" });
  } catch (e) {
    console.log(`  rembg ERR ${imagePath}: ${e}`);
  }
}

async function main() {
  const results: { id: string; count: number; startIdx: number }[] = [];

  for (const { id, bases } of TARGETS) {
    console.log(`\n[${id}]`);

    let frames: Buffer[] = [];
    let startIdx = 0;

    for (const base of bases) {
      console.log(`  probing: ${base}`);
      const result = await probeBase(base);
      if (result.frames.length >= 3) {
        frames = result.frames;
        startIdx = result.startIdx;
        console.log(`  found ${frames.length} frames starting at index ${startIdx}`);
        break;
      } else if (result.frames.length > 0) {
        console.log(`  only ${result.frames.length} frame(s) — insufficient`);
      } else {
        console.log(`  none found`);
      }
    }

    if (frames.length < 3) {
      console.log(`  [SKIP] < 3 frames found`);
      results.push({ id, count: 0, startIdx: 0 });
      continue;
    }

    // Save frames
    const dir = join(PUBLIC_BIKES, id, "360");
    mkdirSync(dir, { recursive: true });

    for (let i = 0; i < frames.length; i++) {
      const dest = join(dir, `${i}.webp`);
      writeFileSync(dest, frames[i]);
    }
    console.log(`  saved ${frames.length} frames`);

    // Apply rembg to all frames
    console.log(`  running rembg...`);
    for (let i = 0; i < frames.length; i++) {
      const dest = join(dir, `${i}.webp`);
      process.stdout.write(`    frame ${i}... `);
      rembgProcess(dest);
    }

    results.push({ id, count: frames.length, startIdx });
  }

  // Print data.ts snippets
  console.log("\n\n=== data.ts frames360 snippets ===\n");
  for (const { id, count } of results) {
    if (count < 3) {
      console.log(`${id}: NO 360 FRAMES — keep frames360: null`);
    } else {
      const arr = Array.from({ length: count }, (_, i) => i);
      console.log(`${id}: frames360: [${arr.join(",")}].map(i => \`/bikes/${id}/360/\${i}.webp\`),`);
    }
  }

  console.log("\nDone.");
}

main().catch((e) => { console.error(e); process.exit(1); });
