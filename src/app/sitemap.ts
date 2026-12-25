import type { MetadataRoute } from "next";
import { englishPath, englishSections } from "@/lib/languages";
import { GUIDES } from "@/lib/guides";
import { listPublishedPosts } from "@/lib/journal/store";
import { siteUrl } from "@/lib/site";
import { listPublicVehicles } from "@/lib/vehicles/store";
import { vehiclePath } from "@/lib/vehicles/types";

// Rendered per request so newly published journal posts are listed at once.
export const dynamic = "force-dynamic";

const STATIC_PAGES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
  { path: "/trade", priority: 0.8, changeFrequency: "monthly" },
  { path: "/careers", priority: 0.7, changeFrequency: "monthly" },
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/services", priority: 0.9, changeFrequency: "monthly" },
  { path: "/journal", priority: 0.9, changeFrequency: "daily" },
  { path: "/guide", priority: 0.9, changeFrequency: "weekly" },
  { path: "/check", priority: 0.9, changeFrequency: "monthly" },
  { path: "/care", priority: 0.7, changeFrequency: "monthly" },
  { path: "/cases", priority: 0.8, changeFrequency: "monthly" },
  { path: "/booking", priority: 0.8, changeFrequency: "monthly" },
  { path: "/used-bikes", priority: 0.7, changeFrequency: "weekly" },
  { path: "/new", priority: 0.6, changeFrequency: "monthly" },
  { path: "/shop", priority: 0.6, changeFrequency: "monthly" },
  { path: "/about", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.7, changeFrequency: "monthly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [posts, bikes] = await Promise.all([listPublishedPosts().catch(() => []), listPublicVehicles().catch(() => [])]);
  const full = (src: string) => (/^https?:/.test(src) ? src : `${base}${src}`);
  const entries: MetadataRoute.Sitemap = [
    ...Object.keys(englishSections).map(key => ({ url: base + englishPath(key), changeFrequency: "weekly" as const, priority: key ? 0.7 : 0.9 })),
    ...STATIC_PAGES.map((p) => ({
      url: `${base}${p.path === "/" ? "" : p.path}`,
      changeFrequency: p.changeFrequency,
      priority: p.priority,
    })),
    ...GUIDES.map((guide) => ({
      url: `${base}/guide/${guide.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...posts.map((post) => ({
      url: `${base}/journal/${post.slug}`,
      lastModified: new Date(post.updatedAt),
      changeFrequency: "monthly" as const,
      priority: 0.7,
      images: post.photos.slice(0, 5).map((p) => full(p.publicUrl)),
    })),
    ...bikes.filter((b) => !b.sold).map((bike) => ({
      url: `${base}${vehiclePath(bike)}`,
      lastModified: new Date(bike.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.6,
      images: bike.photos.slice(0, 5).map((p) => full(p.src)),
    })),
  ];
  return entries.flatMap(entry=>{
    const path=entry.url.slice(base.length);
    if (!/^\/(guide|journal|used-bikes|new)\//.test(path)) {
      const section = path.replace(/^\/en(\/|$)/, "/").slice(1);
      if (!Object.hasOwn(englishSections, section)) return [entry];
      return [{ ...entry, alternates: { languages: {
        "zh-Hant": section ? base + "/" + section : base,
        en: base + englishPath(section),
      } } }];
    }
    const en=base+"/en"+path;
    const alternates={languages:{"zh-Hant":entry.url,en}};
    return [{...entry,alternates},{...entry,url:en,alternates}];
  });
}
