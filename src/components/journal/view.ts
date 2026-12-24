import type { JournalDraft } from "@/lib/journal/types";

/** A post as the public pages read it. The last three fields arrive with the LINE sync; until then they are absent. */
export type JournalView = JournalDraft & {
  genuineParts?: { name: string; partNo?: string }[];
  manualRef?: { title: string; url?: string } | null;
  igPermalink?: string | null;
};

const BRANDS: [name: string, pattern: RegExp][] = [
  ["偉士牌", /偉士牌|vespa|gts\s?\d|lx\s?\d/i],
  ["SYM 三陽", /三陽|\bsym\b|迪爵|\bjet\b|\bdrg\b|\bmmbcu\b|活力|悍將|野狼|\bclbcu\b|\badx/i],
  ["KYMCO 光陽", /光陽|\bkymco\b|\bmany\b|\bgp\s?125|\bvjr\b|雷霆|\bracing\b|金牌|\bktr\b|\bg6\b/i],
  ["YAMAHA 山葉", /山葉|\byamaha\b|勁戰|\bjog\b|\bbws\b|\bforce\b|\blimi\b|\bvinoora\b|\bsmax\b|\bcuxi\b/i],
  ["SUZUKI 台鈴", /台鈴|\bsuzuki\b|\bsui\b|\bsaluto\b|\bgsr\b|\baddress\b|\bnex\b|\bswish\b/i],
  ["Honda 本田", /本田|\bhonda\b|\bct125\b|\bcub\b|\bpcx\b|\bmsx\b/i],
  ["Gogoro", /gogoro/i],
];

/** The make, from whatever the owner typed as the model. Empty when it is not one we know. */
export function brandOf(model: string): string {
  return BRANDS.find(([, pattern]) => pattern.test(model))?.[0] ?? "";
}

export type Filter = { bike?: string; tag?: string };
export type Option = { name: string; count: number };

const has = (post: JournalView, { bike, tag }: Filter) =>
  (!bike || post.bikeModel === bike || brandOf(post.bikeModel) === bike) && (!tag || post.serviceTags.includes(tag));

function count(names: string[]): Option[] {
  const seen = new Map<string, number>();
  for (const n of names) if (n) seen.set(n, (seen.get(n) ?? 0) + 1);
  return [...seen].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

/**
 * What to show and what can still be chosen. Each choice is counted under the other one, so no link leads to nothing.
 * A make is offered first; its models follow once it is chosen.
 */
export function filterPosts(posts: JournalView[], wanted: Filter) {
  const known = (key: "bike" | "tag", value?: string) => (value && posts.some((p) => has(p, { [key]: value })) ? value : undefined);
  const active: Filter = { bike: known("bike", wanted.bike), tag: known("tag", wanted.tag) };
  const byTag = posts.filter((p) => has(p, { tag: active.tag }));
  const brand = active.bike && (brandOf(active.bike) || active.bike);
  return {
    active,
    brand,
    shown: posts.filter((p) => has(p, active)),
    brands: count(byTag.map((p) => brandOf(p.bikeModel) || p.bikeModel)),
    models: brand ? count(byTag.filter((p) => brandOf(p.bikeModel) === brand && p.bikeModel !== brand).map((p) => p.bikeModel)) : [],
    tags: count(posts.filter((p) => has(p, { bike: active.bike })).flatMap((p) => p.serviceTags)),
  };
}

/** Posts under the month of the job, newest month first. They come in the order they were published, which can differ. */
export function byMonth(posts: JournalView[]): { month: string; posts: JournalView[] }[] {
  const months = new Map<string, JournalView[]>();
  for (const post of posts) {
    const month = post.batchDate.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), post]);
  }
  return [...months].sort(([a], [b]) => b.localeCompare(a)).map(([month, posts]) => ({ month, posts }));
}

/** The part before the separator: the rest of a title repeats the shop's name for search results. */
export const shortTitle = (post: JournalView) => post.title.split("｜")[0].trim();

/** Width over height. Phones send 4:3 when a photo has no recorded size. */
export const ratio = (p: { width: number | null; height: number | null }) => (p.width && p.height ? p.width / p.height : 4 / 3);

const https = (url: string | null | undefined, host?: RegExp) => {
  try {
    const u = new URL(url ?? "");
    return u.protocol === "https:" && (!host || host.test(u.hostname)) ? u.href : null;
  } catch {
    return null;
  }
};
export const instagramUrl = (post: JournalView) => https(post.igPermalink, /(^|\.)instagram\.com$/);
export const manual = (post: JournalView) => (post.manualRef?.title.trim() ? { title: post.manualRef.title.trim(), url: https(post.manualRef.url) } : null);
export const partsUsed = (post: JournalView) => (post.genuineParts ?? []).filter((p) => p.name.trim());

/**
 * The text cut at its headings, with the photos dealt out between the pieces in the order they were taken.
 * The first photo opens the page and is not among them.
 */
export function weave<P>(body: string, photos: P[]): { text: string; photos: P[] }[] {
  const texts = body.split(/\r?\n(?=#{2,3}\s)/).map((t) => t.trim()).filter(Boolean);
  if (!texts.length) return photos.length ? [{ text: "", photos }] : [];
  // the last piece is usually the shop's address: photos belong with the work before it
  const places = Math.max(1, texts.length - 1);
  const each = Math.ceil(photos.length / places);
  return texts.map((text, i) => ({ text, photos: i < places ? photos.slice(i * each, (i + 1) * each) : [] }));
}
