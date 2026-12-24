// node scripts/stockroom/webp.mjs /tmp/stock  →  public/stockroom
import { mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";

const from = process.argv[2];
const files = readdirSync(from);
const save = async (image, name, quality) => {
  const { size } = await image.webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`public/stockroom/${name}.webp`);
  console.log(name, Math.round(size / 1024), "KB");
};
mkdirSync("public/stockroom", { recursive: true });
for (const file of files.filter((f) => /^(shelf|bay|bin|bin-front|part-.+|tyre-.+|label-(face|side)-.+)\.png$/.test(f))) {
  const name = file.slice(0, -4);
  const image = sharp(`${from}/${file}`);
  await save(name.startsWith("part-") ? image.resize(540) : image, name.replace("label-face-", "label-").replace("label-side-", "side-"), 82);
}
// the frames of a turn go side by side in one strip
const turns = Map.groupBy(files.filter((f) => /^turn-.+-\d\d\.png$/.test(f)).sort(), (f) => f.slice(5, -7));
for (const [id, frames] of turns) {
  if (frames.length !== 18) continue;
  const { width, height } = await sharp(`${from}/${frames[0]}`).metadata();
  const strip = sharp({ create: { width: width * 18, height, channels: 4, background: "#0000" } });
  await save(strip.composite(frames.map((f, i) => ({ input: `${from}/${f}`, left: i * width, top: 0 }))), `turn-${id}`, 60);
}
