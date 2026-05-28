/**
 * Vespa 360° frames from official Vespa YouTube channel product films.
 * Uses specific video IDs from @vespa channel — short official product films
 * that contain clean studio/product shots (not walkarounds or trade shows).
 *
 * After frame extraction, applies rembg background removal.
 *
 * Run: npx tsx scripts/scrape-vespa-360-cdn.ts
 */

import { execFileSync } from "child_process";
import { writeFileSync, mkdirSync, existsSync, rmSync, readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";

const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const OUT_FILE = join(process.cwd(), "data", "frames360-found.json");
const TMP_DIR = join(process.cwd(), "data", "_vespa_cdn_tmp");
const REMBG_SCRIPT = join(process.cwd(), "scripts", "rembg_one.py");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36";

// Min JPG size: filters black frames and title cards
const MIN_FRAME_BYTES = 30_000;
// Need at least this many valid frames
const MIN_FRAMES_REQUIRED = 8;

interface BikeTarget {
  id: string;
  // Candidate video IDs from @vespa official channel + time windows [start, end]
  videos: { id: string; title: string; windows: [number, number][] }[];
}

const TARGETS: BikeTarget[] = [
  {
    id: "vespa-gts300-2025",
    videos: [
      // "New Vespa GTS. Life. Style." (60s) — most recent GTS product film
      { id: "QzGiT0VSS9Y", title: "New Vespa GTS Life Style 60s",
        windows: [[3, 28], [25, 55], [5, 35]] },
      // "Vespa GTS and GTS SuperTech 2019 - official video" (79s)
      { id: "B0SJFa-ZMcs", title: "Vespa GTS SuperTech official 79s",
        windows: [[3, 28], [25, 55], [50, 75]] },
    ],
  },
  {
    id: "vespa-sprint-150",
    videos: [
      // "Vespa Sprint - IT" (84s) — official Italian Sprint product video
      { id: "W4GA_e0kDis", title: "Vespa Sprint IT 84s",
        windows: [[3, 28], [25, 55], [50, 80]] },
      // "Vespa Sprint" (84s) — English version
      { id: "GoJ5JHC3JwY", title: "Vespa Sprint EN 84s",
        windows: [[3, 28], [25, 55], [50, 80]] },
      // "Vespa Sprint - How it's made" (95s) — factory/product details
      { id: "OPQXDJKZ8es", title: "Vespa Sprint how its made 95s",
        windows: [[3, 28], [25, 55], [60, 90]] },
    ],
  },
  {
    id: "vespa-primavera-150",
    videos: [
      // "Vespa Primavera" (54s) — short official product film
      { id: "43SToTNwTOk", title: "Vespa Primavera 54s",
        windows: [[3, 28], [20, 50]] },
      // "Vespa Primavera - Official video" (99s) — longer official video
      { id: "UvApJ6jpic0", title: "Vespa Primavera Official 99s",
        windows: [[3, 28], [25, 55], [60, 90]] },
      // "Vespa Officina 8 | Vespa Primavera & Vespa GTV" (16s) — very short
      { id: "cCzNbcsxrJ8", title: "Vespa Officina 8 Primavera 16s",
        windows: [[1, 14]] },
    ],
  },
  {
    id: "vespa-gts-supersport-300",
    videos: [
      // "Vespa GTS 300 Super - Official Video" (28s) — very short official film
      { id: "1vrpp_bMT58", title: "Vespa GTS 300 Super official 28s",
        windows: [[2, 27], [1, 20], [8, 26]] },
      // "Vespa GTS and GTS SuperTech 2019 - official video" (79s)
      { id: "B0SJFa-ZMcs", title: "Vespa GTS SuperTech official 79s",
        windows: [[3, 28], [25, 55], [50, 75]] },
    ],
  },
];

function run(cmd: string, args: string[]): string {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", timeout: 120_000 });
  } catch (e: any) {
    return e.stdout ?? e.message ?? "";
  }
}

function getDirectUrl(videoId: string): string | null {
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  const out = run("yt-dlp", [
    "--format", "bestvideo[ext=mp4][height<=720]/bestvideo[height<=720]/best[height<=720]",
    "--get-url", "--no-playlist", url,
  ]);
  const directUrl = out.trim().split("\n")[0];
  return directUrl && directUrl.startsWith("http") ? directUrl : null;
}

function extractFrames(streamUrl: string, outDir: string, start: number, end: number, count: number): string[] {
  mkdirSync(outDir, { recursive: true });
  // Clear previous frames
  try {
    for (const f of readdirSync(outDir)) {
      if (f.endsWith(".jpg")) rmSync(join(outDir, f));
    }
  } catch { /* ignore */ }

  const duration = end - start;
  const fps = count / duration;
  const pattern = join(outDir, "%04d.jpg");
  run("ffmpeg", [
    "-ss", String(start),
    "-t", String(duration),
    "-i", streamUrl,
    "-vf", `fps=${fps.toFixed(4)},scale=800:-2`,
    "-q:v", "2",
    "-frames:v", String(count),
    "-y", pattern,
  ]);
  return readdirSync(outDir)
    .filter(f => f.endsWith(".jpg"))
    .sort()
    .map(f => join(outDir, f));
}

function isUsableFrame(jpgPath: string): boolean {
  try { return statSync(jpgPath).size >= MIN_FRAME_BYTES; } catch { return false; }
}

function rembgProcess(imagePath: string): boolean {
  try {
    execFileSync("python3", [REMBG_SCRIPT, imagePath], { stdio: "pipe", timeout: 30_000 });
    return true;
  } catch { return false; }
}

// Returns true if center region of rembg output has visible bike content (alpha > 100 in center).
function hasVisibleContent(imagePath: string): boolean {
  try {
    const py = `
from PIL import Image
img = Image.open(${JSON.stringify(imagePath)})
if img.mode != 'RGBA': print('0'); exit()
w, h = img.size
total = 0
count = 0
for y in range(h//4, 3*h//4, 4):
  for x in range(w//4, 3*w//4, 4):
    total += img.getpixel((x, y))[3]
    count += 1
print('1' if count > 0 and total/count > 100 else '0')
`;
    const out = execFileSync("python3", ["-c", py], { encoding: "utf8", timeout: 10_000 });
    return out.trim() === "1";
  } catch { return false; }
}

async function processTarget(target: BikeTarget): Promise<string[]> {
  console.log(`\n[${target.id}]`);
  const tmpBikeDir = join(TMP_DIR, target.id);
  const framesDir = join(tmpBikeDir, "frames");
  mkdirSync(tmpBikeDir, { recursive: true });

  for (const video of target.videos) {
    console.log(`  video: ${video.id} "${video.title}"`);

    const directUrl = getDirectUrl(video.id);
    if (!directUrl) { console.log("  could not get stream URL — skip"); continue; }
    console.log(`  stream: ${directUrl.slice(0, 80)}...`);

    for (const [start, end] of video.windows) {
      const FRAMES_COUNT = 18;
      console.log(`  window ${start}s–${end}s`);
      const jpgFiles = extractFrames(directUrl, framesDir, start, end, FRAMES_COUNT);
      const usable = jpgFiles.filter(isUsableFrame);
      console.log(`  ${jpgFiles.length} extracted, ${usable.length} usable (>=${MIN_FRAME_BYTES/1000}KB)`);

      if (usable.length < MIN_FRAMES_REQUIRED) {
        console.log("  too few usable frames — try next window");
        continue;
      }

      // Apply rembg to all usable frames first (in temp dir)
      console.log(`  applying rembg to ${usable.length} frames...`);
      const rembgPaths: string[] = [];
      for (let i = 0; i < usable.length; i++) {
        process.stdout.write(`    [${i + 1}/${usable.length}] `);
        if (rembgProcess(usable[i])) {
          rembgPaths.push(usable[i]);
          process.stdout.write("ok\n");
        } else {
          process.stdout.write("err\n");
        }
      }

      if (rembgPaths.length < MIN_FRAMES_REQUIRED) {
        console.log("  rembg failed on too many frames — try next");
        continue;
      }

      // Quality check: ensure bike is actually visible (not erased by rembg)
      const visiblePaths = rembgPaths.filter(hasVisibleContent);
      console.log(`  quality check: ${visiblePaths.length}/${rembgPaths.length} frames have visible content`);
      if (visiblePaths.length < MIN_FRAMES_REQUIRED) {
        console.log("  rembg erased too much (dark/complex background) — try next");
        continue;
      }

      // Save to public/bikes/{id}/360/
      const destDir = join(PUBLIC_BIKES, target.id, "360");
      mkdirSync(destDir, { recursive: true });
      const saved: string[] = [];
      for (let i = 0; i < visiblePaths.length; i++) {
        const destPath = join(destDir, `${i}.webp`);
        const buf = require("fs").readFileSync(visiblePaths[i]);
        writeFileSync(destPath, buf);
        saved.push(`/bikes/${target.id}/360/${i}.webp`);
      }
      console.log(`  ✓ saved ${saved.length} frames (${start}s–${end}s, video ${video.id})`);
      return saved;
    }
    console.log(`  all windows failed for video ${video.id}`);
  }

  console.log(`  ✗ no good frames found for ${target.id}`);
  return [];
}

async function main() {
  mkdirSync(TMP_DIR, { recursive: true });
  const results: Record<string, string[]> = {};

  for (const target of TARGETS) {
    const saved = await processTarget(target);
    if (saved.length >= 6) results[target.id] = saved;
  }

  try { rmSync(TMP_DIR, { recursive: true, force: true }); } catch { /* ignore */ }

  // Merge with existing frames360-found.json
  let existing: Record<string, string[]> = {};
  try { existing = JSON.parse(readFileSync(OUT_FILE, "utf8")); } catch { /* ok */ }
  const merged = { ...existing, ...results };
  writeFileSync(OUT_FILE, JSON.stringify(merged, null, 2));

  console.log("\n─────────────────────────────────────────────────");
  console.log(`Total bikes with 360° in frames360-found.json: ${Object.keys(merged).length}`);
  const found = Object.keys(results);
  console.log(`Vespa found this run: ${found.length > 0 ? found.join(", ") : "(none)"}`);

  if (found.length > 0) {
    console.log("\nNext: update data.ts frames360:");
    for (const [id, paths] of Object.entries(results)) {
      console.log(`  ${id}: ${paths.length} frames`);
      console.log(`    frames360: Array.from({length: ${paths.length}}, (_, i) => \`/bikes/${id}/360/\${i}.webp\`),`);
    }
  }

  // Print bikes that still need frames360: null
  const allVespa = ["vespa-gts300-2025", "vespa-sprint-150", "vespa-primavera-150", "vespa-gts-supersport-300"];
  const stillNull = allVespa.filter(id => !results[id]);
  if (stillNull.length > 0) {
    console.log("\nStill need frames360: null in data.ts:");
    stillNull.forEach(id => console.log(`  ${id}`));
  }
}

main().catch(e => { console.error(e); process.exit(1); });
