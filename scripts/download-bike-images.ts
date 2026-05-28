/**
 * Downloads all newBike imageUrl + frames360 to public/bikes/.
 * Run: npm run download:images
 */

import { newBikes } from "../src/lib/data.js";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "image/webp,image/png,image/*,*/*;q=0.9",
};

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function extOf(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const seg = pathname.split("/").pop() ?? "";
    const dot = seg.lastIndexOf(".");
    if (dot === -1) return "jpg";
    return seg.slice(dot + 1).split("?")[0].toLowerCase();
  } catch {
    return "jpg";
  }
}

async function download(url: string, dest: string, referer?: string): Promise<boolean> {
  try {
    const headers: Record<string, string> = { ...HEADERS };
    if (referer) headers["Referer"] = referer;
    const res = await fetch(url, { headers });
    if (!res.ok) {
      console.log(`  SKIP ${res.status}  ${url}`);
      return false;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(dest, buf);
    console.log(`  ✓  ${dest.replace(process.cwd(), "")}`);
    return true;
  } catch (e: unknown) {
    console.log(`  ERR  ${url} — ${e instanceof Error ? e.message : e}`);
    return false;
  }
}

async function main() {
  mkdirSync(PUBLIC_BIKES, { recursive: true });

  for (const bike of newBikes) {
    const bikeDir = join(PUBLIC_BIKES, bike.id);
    mkdirSync(bikeDir, { recursive: true });

    // ── Main image ─────────────────────────────────────────────────────────
    if (bike.imageUrl) {
      const ext = extOf(bike.imageUrl);
      const dest = join(bikeDir, `main.${ext}`);
      if (!existsSync(dest)) {
        console.log(`[${bike.id}] main`);
        await download(bike.imageUrl, dest, bike.officialPageUrl);
        await sleep(300);
      }
    }

    // ── 360 frames ─────────────────────────────────────────────────────────
    if (bike.frames360?.length) {
      const dir360 = join(bikeDir, "360");
      mkdirSync(dir360, { recursive: true });

      for (let i = 0; i < bike.frames360.length; i++) {
        const url = bike.frames360[i];
        const ext = extOf(url);
        const dest = join(dir360, `${i}.${ext}`);
        if (!existsSync(dest)) {
          console.log(`[${bike.id}] 360 frame ${i + 1}/${bike.frames360.length}`);
          await download(url, dest, bike.officialPageUrl);
          await sleep(200);
        }
      }
    }
  }

  console.log("\n✓ All done.\n");
}

main().catch(console.error);
