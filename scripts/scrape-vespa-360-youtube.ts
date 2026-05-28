/**
 * Extract 360° frames for Vespa bikes from YouTube walkaround/exterior videos.
 * Targets "walkaround" style videos that start immediately with product shots,
 * not "official presentation" videos which start with trade show intro footage.
 *
 * Run: npx tsx scripts/scrape-vespa-360-youtube.ts
 *
 * Output:
 *   - public/bikes/{id}/360/{n}.webp  (downloaded frames)
 *   - data/frames360-found.json       (appended)
 */

import { execFileSync, execFile } from "child_process";
import { writeFileSync, mkdirSync, existsSync, rmSync, readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { promisify } from "util";

const execAsync = promisify(execFile);
const PUBLIC_BIKES = join(process.cwd(), "public", "bikes");
const OUT_FILE = join(process.cwd(), "data", "frames360-found.json");
const TMP_DIR = join(process.cwd(), "data", "_vespa_yt_tmp");
const FRAMES_TARGET = 18;
// Min file size in bytes — small files are likely black/blank frames or title cards
const MIN_FRAME_BYTES = 15_000;

interface BikeTarget {
  id: string;
  searches: string[];
  // Multiple time windows to try per video — first that yields enough usable frames wins
  timeWindows: [number, number][];
}

const TARGETS: BikeTarget[] = [
  {
    id: "vespa-gts300-2025",
    searches: [
      "ytsearch1:Vespa GTS 300 HPE 360 walkaround exterior",
      "ytsearch1:Vespa GTS 300 HPE close up walkaround",
      "ytsearch1:Vespa GTS 300 HPE design exterior 2024",
      "ytsearch1:Vespa GTS 300 HPE official product video",
      "ytsearch1:Piaggio Vespa GTS 300 walkaround review",
    ],
    timeWindows: [[0, 25], [20, 50], [45, 75], [10, 40]],
  },
  {
    id: "vespa-sprint-150",
    searches: [
      "ytsearch1:Vespa Sprint 150 walkaround exterior 360",
      "ytsearch1:Vespa Sprint 150 close up design",
      "ytsearch1:Vespa Sprint S 150 exterior walkaround",
      "ytsearch1:Vespa Sprint 150 ABS walkaround",
      "ytsearch1:Vespa Sprint 150 product video design",
    ],
    timeWindows: [[0, 25], [20, 50], [10, 40], [45, 75]],
  },
  {
    id: "vespa-primavera-150",
    searches: [
      "ytsearch1:Vespa Primavera 150 walkaround exterior 360",
      "ytsearch1:Vespa Primavera 150 close up design",
      "ytsearch1:Vespa Primavera ABS 150 exterior review",
      "ytsearch1:Vespa Primavera 150 product video design",
      "ytsearch1:Piaggio Vespa Primavera 150 walkaround",
    ],
    timeWindows: [[0, 25], [20, 50], [10, 40], [45, 75]],
  },
  {
    id: "vespa-gts-supersport-300",
    searches: [
      "ytsearch1:Vespa GTS Super Sport 300 walkaround exterior",
      "ytsearch1:Vespa GTS SuperSport 300 HPE close up design",
      "ytsearch1:Vespa GTS SuperSport 300 product video",
      "ytsearch1:Vespa GTS SuperSport 300 walkaround review",
      "ytsearch1:Piaggio Vespa GTS SuperSport 300 exterior",
    ],
    timeWindows: [[0, 25], [20, 50], [10, 40], [45, 75]],
  },
];

function run(cmd: string, args: string[]): string {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", timeout: 120_000 });
  } catch (e: any) {
    return e.stdout ?? e.message ?? "";
  }
}

async function findYouTubeUrl(searches: string[]): Promise<string | null> {
  for (const query of searches) {
    console.log(`  search: ${query}`);
    const out = run("yt-dlp", [
      "--get-id",
      "--match-filter", "duration < 600",
      "--no-playlist",
      query,
    ]);
    const videoId = out.trim().split("\n")[0];
    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      const url = `https://www.youtube.com/watch?v=${videoId}`;
      console.log(`  found: ${url}`);
      return url;
    }
  }
  return null;
}

function extractFrames(videoPath: string, outDir: string, start: number, duration: number, count: number): string[] {
  mkdirSync(outDir, { recursive: true });
  // Clear any previous frames in this dir
  try {
    for (const f of readdirSync(outDir)) {
      if (f.endsWith(".jpg")) rmSync(join(outDir, f));
    }
  } catch { /* ignore */ }

  const fps = count / duration;
  const pattern = join(outDir, "%04d.jpg");
  const args = [
    "-ss", String(start),
    "-t", String(duration),
    "-i", videoPath,
    "-vf", `fps=${fps.toFixed(4)},scale=800:-2`,
    "-q:v", "2",
    "-frames:v", String(count),
    "-y",
    pattern,
  ];
  run("ffmpeg", args);
  return readdirSync(outDir)
    .filter(f => f.endsWith(".jpg"))
    .sort()
    .map(f => join(outDir, f));
}

function convertToWebp(jpgPath: string, webpPath: string): boolean {
  try {
    const py = `from PIL import Image; Image.open(${JSON.stringify(jpgPath)}).convert("RGB").save(${JSON.stringify(webpPath)}, "WEBP", quality=85)`;
    execFileSync("python3", ["-c", py], { timeout: 10_000 });
    return existsSync(webpPath);
  } catch {
    return false;
  }
}

// Returns true if the jpg looks like a real product shot (not a dark/blank/title-card frame).
// Check: file size above minimum threshold.
function isUsableFrame(jpgPath: string): boolean {
  try {
    return statSync(jpgPath).size >= MIN_FRAME_BYTES;
  } catch {
    return false;
  }
}

async function getDirectUrl(youtubeUrl: string): Promise<string | null> {
  const out = run("yt-dlp", [
    "--format", "bestvideo[ext=mp4][height<=720]/bestvideo[height<=720]/best[height<=720]",
    "--get-url",
    "--no-playlist",
    youtubeUrl,
  ]);
  const directUrl = out.trim().split("\n")[0];
  return directUrl && directUrl.startsWith("http") ? directUrl : null;
}

async function processTarget(target: BikeTarget): Promise<string[]> {
  console.log(`\n[${target.id}]`);
  const tmpBikeDir = join(TMP_DIR, target.id);
  mkdirSync(tmpBikeDir, { recursive: true });
  const framesDir = join(tmpBikeDir, "frames");

  const videoUrl = await findYouTubeUrl(target.searches);
  if (!videoUrl) {
    console.log("  no video found");
    return [];
  }

  console.log(`  getting direct stream URL`);
  const directUrl = await getDirectUrl(videoUrl);
  if (!directUrl) {
    console.log("  could not get direct URL");
    return [];
  }
  console.log(`  streaming: ${directUrl.slice(0, 80)}...`);

  // Try each time window; pick first that has enough usable frames
  for (const [start, end] of target.timeWindows) {
    const duration = end - start;
    console.log(`  trying window ${start}s–${end}s (${FRAMES_TARGET} frames)`);
    const jpgFiles = extractFrames(directUrl, framesDir, start, duration, FRAMES_TARGET);
    if (jpgFiles.length === 0) {
      console.log("  no frames extracted");
      continue;
    }

    const usable = jpgFiles.filter(isUsableFrame);
    const usablePct = Math.round(usable.length / jpgFiles.length * 100);
    console.log(`  ${jpgFiles.length} frames extracted, ${usable.length} usable (${usablePct}%)`);

    if (usable.length < 12) {
      console.log("  too few usable frames, trying next window");
      continue;
    }

    // Good window — save usable frames to public/
    const destDir = join(PUBLIC_BIKES, target.id, "360");
    mkdirSync(destDir, { recursive: true });

    const saved: string[] = [];
    // Use only usable frames, re-index from 0
    for (let i = 0; i < usable.length; i++) {
      const webpDest = join(destDir, `${i}.webp`);
      if (convertToWebp(usable[i], webpDest)) {
        saved.push(`/bikes/${target.id}/360/${i}.webp`);
        process.stdout.write(".");
      }
    }
    process.stdout.write("\n");
    console.log(`  ✓ saved ${saved.length} frames from window ${start}s–${end}s`);
    return saved;
  }

  console.log(`  ✗ no good window found`);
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

  let existing: Record<string, string[]> = {};
  try { existing = JSON.parse(readFileSync(OUT_FILE, "utf8")); } catch { /* ok */ }
  const merged = { ...existing, ...results };
  writeFileSync(OUT_FILE, JSON.stringify(merged, null, 2));

  console.log("\n─────────────────────────────────────────────────");
  console.log(`Total bikes with 360° in frames360-found.json: ${Object.keys(merged).length}`);
  console.log(`Vespa 360° found this run: ${Object.keys(results).length > 0 ? Object.keys(results).join(", ") : "(none)"}`);

  if (Object.keys(results).length > 0) {
    console.log("\nNext: update data.ts frames360 for these Vespa bikes:");
    for (const [id, paths] of Object.entries(results)) {
      console.log(`  ${id}: ${paths.length} frames`);
      console.log(`    frames360: Array.from({length: ${paths.length}}, (_, i) => \`/bikes/${id}/360/\${i}.webp\`),`);
    }
  }
}

main().catch(e => { console.error(e); process.exit(1); });
