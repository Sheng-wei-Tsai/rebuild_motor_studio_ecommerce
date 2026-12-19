import { readFile } from "node:fs/promises";
export const dynamic = "force-static";
export async function GET() {
  const raw = await readFile(process.cwd() + "/data/hfd-overseas.csv", "utf8");
  return Response.json(
    raw
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line) => {
        const [brand, no, item, model, source, url] = line.split(",");
        return { brand, no, item, model, source, url, series: "" };
      }),
  );
}
