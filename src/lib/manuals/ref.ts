import type { Fact, ShopManual, Source } from "./types";

/** What a journal post stores. SYNC owns the journal field; this is the only shape shared. */
export type ManualRef = { title: string; url?: string };

const LEAD = "參考手冊：";

export function manualRef(source: Pick<Source, "title" | "edition" | "url" | "access">, page?: number): ManualRef {
  const title = `${source.title}${source.edition ? `（${source.edition}）` : ""}${page ? ` PDF 第 ${page} 頁` : ""}`;
  return { title, url: pageUrl(source.url, page) };
}

/** The shop's own copy: title and edition only. Its shelf and private link stay in the admin. */
export const shopManualRef = (m: Pick<ShopManual, "title" | "edition">): ManualRef => ({ title: `${m.title}${m.edition ? `（${m.edition}）` : ""}` });

export const factRef = (fact: Pick<Fact, "page">, source: Source) => manualRef(source, fact.page);

export const pageUrl = (url: string, page?: number) => (page && url.includes(".pdf") ? `${url}#page=${page}` : url);

export const manualRefLine = (ref: ManualRef) => `${LEAD}${ref.title}${ref.url ? `｜${ref.url}` : ""}`;

/** Reads a line made by manualRefLine(). Null for anything else, including links that are not https. */
export function parseManualRefLine(line: string): ManualRef | null {
  const s = line.trim();
  if (!s.startsWith(LEAD) || s.includes("\n")) return null;
  const cut = s.lastIndexOf("｜");
  const title = s.slice(LEAD.length, cut < 0 ? undefined : cut).trim();
  if (!title || title.length > 160) return null;
  if (cut < 0) return { title };
  const url = s.slice(cut + 1).trim();
  try {
    if (new URL(url).protocol !== "https:" || url.length > 500) return null;
  } catch {
    return null;
  }
  return { title, url };
}
