// The version of a photo Instagram is given. Meta accepts JPEG only, 8 MB, up
// to 1440 px wide, between 4:5 and 1.91:1, and crops a whole carousel to the
// shape of its first photo. Phone photos are 3:4, so they never fit as they are.

import sharp from "sharp";

export const IG_MIN_RATIO = 4 / 5;
export const IG_MAX_RATIO = 1.91;
const WIDTH = 1440;
/** Losing up to this much of a side to a crop goes unnoticed; beyond it, borders are kinder. */
const CROP_LIMIT = 0.12;
const BORDER = "#17181a";

export function frameRatio(first: { width: number | null; height: number | null }): number {
  const ratio = first.width && first.height ? first.width / first.height : 1;
  return Math.min(IG_MAX_RATIO, Math.max(IG_MIN_RATIO, ratio));
}

export async function instagramJpeg(data: Buffer, ratio: number): Promise<Buffer> {
  const upright = await sharp(data, { limitInputPixels: 60_000_000 }).rotate().toBuffer({ resolveWithObject: true });
  const own = upright.info.width / upright.info.height;
  const lost = 1 - Math.min(own, ratio) / Math.max(own, ratio);
  // Rounding must not push the frame past Meta's limits.
  const height = ratio <= IG_MIN_RATIO ? Math.floor(WIDTH / ratio) : Math.ceil(WIDTH / ratio);
  return sharp(upright.data)
    .resize({ width: WIDTH, height, fit: lost <= CROP_LIMIT ? "cover" : "contain", background: BORDER })
    .flatten({ background: BORDER })
    .toColourspace("srgb")
    .jpeg({ quality: 88, progressive: false })
    .toBuffer();
}
