// Writes data/hfd-parts-index.json, the catalogue the browser searches, from the CSV files.
// Run `npm run parts:index` after data/hfd-parts.csv or data/hfd-series.csv changes.

import { writeFileSync } from "node:fs";
import { readCatalog } from "../src/lib/guides";
import { packRows } from "../src/lib/parts-search/pack";

async function main() {
  const { parts, seriesOf } = await readCatalog();
  const text = JSON.stringify(packRows(parts, seriesOf)) + "\n";
  writeFileSync("data/hfd-parts-index.json", text);
  console.log(`data/hfd-parts-index.json: ${parts.length} rows, ${text.length} characters`);
}
void main();
