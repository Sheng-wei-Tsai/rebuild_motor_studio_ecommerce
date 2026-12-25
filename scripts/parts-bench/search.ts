// Measures the parts search without a browser: size, opening, memory and every kind of query,
// next to the search it replaced (copied from commit eb095fe). Run: npm run bench:parts

import { brotliCompressSync, gzipSync } from "node:zlib";
import { readCatalog } from "../../src/lib/guides";
import { packRows, type Pack, type Row } from "../../src/lib/parts-search/pack";
import { BRANDS, openCatalog, search } from "../../src/lib/parts-search/search";
import { madeUpRows, quantile } from "./made-up";

const ROUNDS = 60;
const oldNorm = (s: string) => s.normalize("NFKC").toUpperCase().replace(/[\s-]/g, "");

/** The stock page's search before this change: every row of the catalogue for every keystroke. */
function oldSearch(rows: (Row & { series: string })[], text: string) {
  const terms = text.trim().split(/\s+/).map(oldNorm);
  const found = new Map<string, Row[]>();
  for (const p of rows) {
    const str = oldNorm([p.brand, BRANDS[p.brand as keyof typeof BRANDS], p.partNo, p.item, p.series, p.model, p.source].join("|"));
    if (!terms.every((t) => str.includes(t))) continue;
    const ref = `${p.brand}:${p.partNo.toUpperCase()}`;
    if (!found.has(ref)) found.set(ref, []);
    found.get(ref)!.push(p);
  }
  return found.size;
}

const ms = (n: number) => n.toFixed(n < 1 ? 3 : 2);
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
function times(rounds: number, work: () => void) {
  const list: number[] = [];
  for (let i = 0; i < rounds; i++) {
    const from = performance.now();
    work();
    list.push(performance.now() - from);
  }
  return list;
}

function report(name: string, rows: Row[], seriesOf: Map<string, string>, queries: [string, string][]) {
  const text = JSON.stringify(packRows(rows, seriesOf));
  const collect = (globalThis as { gc?: () => void }).gc;
  collect?.();
  const before = process.memoryUsage();
  const from = performance.now();
  const pack = JSON.parse(text) as Pack;
  const parsed = performance.now();
  const cat = openCatalog(pack);
  const opened = performance.now();
  collect?.();
  const after = process.memoryUsage();
  const used = after.heapUsed - before.heapUsed + after.arrayBuffers - before.arrayBuffers;
  console.log(`\n## ${name}: ${rows.length} rows, ${cat.parts.length} parts, ${cat.places.length} bikes\n`);
  console.log(`File ${kb(Buffer.byteLength(text))}, gzip ${kb(gzipSync(text).length)}, brotli ${kb(brotliCompressSync(text).length)}`);
  console.log(`First open: parse ${ms(parsed - from)} ms, index ${ms(opened - parsed)} ms. Memory ${collect ? kb(used) : "needs --expose-gc"}, of it posting lists ${kb(cat.partText.list.byteLength + cat.placeText.list.byteLength)}\n`);
  console.log("| Query | Kind | Found | New p50 | New p95 | Old p50 | Old p95 |\n| --- | --- | --: | --: | --: | --: | --: |");
  const old = rows.map((r) => ({ ...r, series: seriesOf.get(`${r.brand}:${r.model}`) ?? "" }));
  for (const [kind, q] of queries) {
    const now = times(ROUNDS * 5, () => search(cat, q)), was = times(rows.length > 10_000 ? 8 : ROUNDS, () => oldSearch(old, q));
    const line = [now, was].flatMap((t) => [quantile(t, 0.5), quantile(t, 0.95)].map((t) => `${ms(t)} ms`));
    console.log(`| ${q} | ${kind} | ${search(cat, q).ids.length} | ${line.join(" | ")} |`);
  }
}

async function main() {
  const { parts, seriesOf } = await readCatalog();
  report("Catalogue", parts, seriesOf, [
    ["one character", "塞"], ["short Chinese", "皮帶"], ["long Chinese", "離合器牽轉具總成"], ["shop word", "來令片"], ["number, start", "4C6"],
    ["number, piece", "7641"], ["whole number", "4C6-E7641-00"], ["mixed", "勁戰 火星塞"], ["mixed, no space", "迪爵火星塞"], ["no result", "ZZ99排氣"],
  ]);
  const more = madeUpRows(parts, 50_000);
  const some = more[25_000];
  report("Made-up rows", more, new Map(), [
    ["one character", "塞"], ["short Chinese", "皮帶"], ["long Chinese", "離合器牽轉具總成"], ["shop word", "來令片"], ["number, start", some.partNo.slice(0, 3)],
    ["number, piece", some.partNo.slice(4, 8)], ["whole number", some.partNo], ["mixed", `${some.model.split(" ")[1]} ${some.item.slice(0, 2)}`],
    ["mixed, no space", `${some.model.split(" ")[1]}${some.item.replace(/[^\p{Script=Han}].*/u, "").slice(0, 2)}`], ["no result", "ZZ99排氣"],
  ]);
}
void main();
