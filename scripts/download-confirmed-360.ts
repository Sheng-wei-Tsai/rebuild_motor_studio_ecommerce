/**
 * Download 360° frames for confirmed CDN sources:
 *  - kymco-dtx360       (KYMCO showcase, 12 frames .png)
 *  - kymco-like-125     (KYMCO showcase, 12 frames .png)
 *  - kymco-krv-moto-180 (KYMCO showcase, 12 frames .png)
 *  - sym-jet-sr-125     (SYM /360/ subfolder, 8 frames)
 *
 * KYMCO showcase PNGs are palette-indexed with transparency — convert to RGBA WEBP directly.
 * SYM /360/ frames already have RGBA — save directly as WEBP.
 */
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

const PUBLIC = join(process.cwd(), "public", "bikes");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const CONFIRMED: {
  id: string;
  base: string;
  frames: number[];
  ext: string;
  referer: string;
}[] = [
  {
    id: "kymco-dtx360",
    base: "https://www.kymco.com.tw/storage/app/media/Motors/Maxi/Xciting-X350/showcase/01-brown-gold/",
    frames: [1,2,3,4,5,6,7,8,9,10,11,12],
    ext: ".png",
    referer: "https://www.kymco.com.tw/",
  },
  {
    id: "kymco-like-125",
    base: "https://www.kymco.com.tw/storage/app/media/Motors/7th/125/LIKE125/euro/showcase/01-green/",
    frames: [1,2,3,4,5,6,7,8,9,10,11,12],
    ext: ".png",
    referer: "https://www.kymco.com.tw/",
  },
  {
    id: "kymco-krv-moto-180",
    base: "https://www.kymco.com.tw/storage/app/media/Motors/7th/180/krv_moto/showcase/01-green/",
    frames: [1,2,3,4,5,6,7,8,9,10,11,12],
    ext: ".png",
    referer: "https://www.kymco.com.tw/",
  },
  {
    id: "sym-jet-sr-125",
    base: "https://tw.sym-global.com/storage/system/product/125cc-150cc/jetsr/360/",
    frames: [1,2,3,4,5,6,7,8],
    ext: ".webp",
    referer: "https://tw.sym-global.com/",
  },
];

async function download(url: string, referer: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Referer: referer, Accept: "image/*,*/*;q=0.8" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.byteLength > 5_000 ? buf : null;
  } catch { return null; }
}

async function main() {
  for (const { id, base, frames, ext, referer } of CONFIRMED) {
    console.log(`\n[${id}] downloading ${frames.length} frames`);
    const dir = join(PUBLIC, id, "360");
    mkdirSync(dir, { recursive: true });

    let ok = 0;
    for (let i = 0; i < frames.length; i++) {
      const srcIdx = frames[i];
      const url = `${base}${srcIdx}${ext}`;
      const buf = await download(url, referer);
      if (!buf) {
        console.log(`  frame ${srcIdx} failed`);
        continue;
      }
      const dest = join(dir, `${i}.webp`);
      writeFileSync(dest, buf);
      ok++;
      process.stdout.write(`  ${i}(←${srcIdx}) `);
    }
    console.log(`\n  saved ${ok}/${frames.length}`);
  }

  // Convert KYMCO palette PNGs → RGBA WEBP using Python
  const { execFileSync } = await import("child_process");
  const py = `
from PIL import Image
import sys, os, glob

dirs = [
  "public/bikes/kymco-dtx360/360",
  "public/bikes/kymco-like-125/360",
  "public/bikes/kymco-krv-moto-180/360",
]
for d in dirs:
    files = sorted(glob.glob(d + "/*.webp"))
    for f in files:
        img = Image.open(f).convert("RGBA")
        img.save(f, "WEBP", lossless=True)
    import numpy as np
    if files:
        sample = Image.open(files[0]).convert("RGBA")
        a = np.array(sample)[:,:,3]
        total = a.size
        semi = int((((a>10) & (a<245)).sum()))
        opaque = int((a>=245).sum())
        print(f"{d}: {len(files)} frames  semi={100*semi/total:.1f}%  opaque={100*opaque/total:.1f}%  {sample.size}")
`;
  execFileSync("python3", ["-c", py], { stdio: "inherit" });
}

main().catch((e) => { console.error(e); process.exit(1); });
