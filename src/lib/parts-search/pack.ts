// The catalogue as the browser gets it: the same rows as the CSV, each text written once.
// data/hfd-parts-index.json is made by scripts/build-parts-index.ts and never edited by hand.

export type Row = { brand: string; partNo: string; item: string; model: string; source: string; url: string };

export type Pack = {
  brands: string[];
  sources: string[];
  items: string[];
  /** Web pages and PDF files, without the page. */
  urls: string[];
  /** A bike as one source lists it: brand, source, model, series. In the order the bikes are shown. */
  places: [number, number, string, string][];
  /** Brand, part number, item, then place, url and page (0 for none) for every row. */
  parts: [number, string, number, number[]][];
};

const PAGE = /#page=(\d+)$/;

export function packRows(rows: Row[], seriesOf: Map<string, string> = new Map()): Pack {
  const list = () => {
    const at = new Map<string, number>();
    return (text: string) => at.get(text) ?? at.set(text, at.size).size - 1;
  };
  const shown = [...new Map(rows.map((r) => [`${r.brand}|${r.source}|${r.model}`, r])).values()]
    .sort((a, b) => a.model.localeCompare(b.model, "zh-Hant", { numeric: true }));
  const placeAt = new Map(shown.map((r, i) => [`${r.brand}|${r.source}|${r.model}`, i]));
  const brands: string[] = [], sources: string[] = [], items: string[] = [], urls: string[] = [];
  const brand = list(), source = list(), item = list(), url = list();
  const put = (into: string[], at: number, text: string) => {
    into[at] = text;
    return at;
  };
  const parts = new Map<string, Pack["parts"][number]>();
  for (const r of rows) {
    const key = `${r.brand}|${r.partNo}|${r.item}`;
    let part = parts.get(key);
    if (!part) parts.set(key, part = [put(brands, brand(r.brand), r.brand), r.partNo, put(items, item(r.item), r.item), []]);
    const page = PAGE.exec(r.url)?.[1];
    const file = page ? r.url.slice(0, r.url.lastIndexOf("#")) : r.url;
    part[3].push(placeAt.get(`${r.brand}|${r.source}|${r.model}`)!, put(urls, url(file), file), Number(page ?? 0));
  }
  return {
    brands, items, urls,
    places: shown.map((r) => [brand(r.brand), put(sources, source(r.source), r.source), r.model, seriesOf.get(`${r.brand}:${r.model}`) ?? ""]),
    sources,
    parts: [...parts.values()],
  };
}

export const pageUrl = (url: string, page: number) => (page ? `${url}#page=${page}` : url);
