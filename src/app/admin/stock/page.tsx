import { readFile } from "node:fs/promises";
import StockDesk from "./StockDesk";

export default async function StockPage() {
  // The catalog verifier enforces six plain fields with no embedded commas.
  const read = async (name: string) =>
    (await readFile(process.cwd() + "/data/" + name, "utf8"))
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((line) => line.split(","));
  const series = new Map(
    (await read("hfd-series.csv")).map(([name, brand, model]) => [
      brand + ":" + model,
      name,
    ]),
  );
  const rows = (await read("hfd-parts.csv")).map(
    ([brand, no, item, model, source, url]) => ({
      brand,
      no,
      item,
      model,
      source,
      url,
      series: series.get(brand + ":" + model) ?? "",
    }),
  );
  return <StockDesk rows={rows} />;
}
