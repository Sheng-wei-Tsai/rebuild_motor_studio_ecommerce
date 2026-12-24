// node scripts/stockroom/webp.mjs /tmp/stock  →  public/stockroom
import { mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";

const from = process.argv[2];
mkdirSync("public/stockroom", { recursive: true });
for (const file of readdirSync(from).filter((f) => /^(shelf|bay|bin|bin-front|part-.+|tyre-.+)\.png$/.test(f))) {
  const name = file.slice(0, -4);
  let image = sharp(`${from}/${file}`);
  if (name.startsWith("part-")) image = image.resize(540);
  const { size } = await image.webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(`public/stockroom/${name}.webp`);
  console.log(name, Math.round(size / 1024), "KB");
}
