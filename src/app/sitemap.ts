import type { MetadataRoute } from "next";
import { usedBikes } from "@/lib/data";
import { GUIDES } from "@/lib/guides";
import { listPublishedPosts } from "@/lib/journal/store";
import { siteUrl } from "@/lib/line/client";

// Rendered per request so newly published journal posts are listed at once.
export const dynamic = "force-dynamic";

const STATIC_PAGES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/services", priority: 0.9, changeFrequency: "monthly" },
  { path: "/journal", priority: 0.9, changeFrequency: "daily" },
  { path: "/guide", priority: 0.9, changeFrequency: "weekly" },
  { path: "/check", priority: 0.9, changeFrequency: "monthly" },
  { path: "/cases", priority: 0.8, changeFrequency: "monthly" },
  { path: "/booking", priority: 0.8, changeFrequency: "monthly" },
  { path: "/used-bikes", priority: 0.7, changeFrequency: "weekly" },
  { path: "/new", priority: 0.6, changeFrequency: "monthly" },
  { path: "/shop", priority: 0.6, changeFrequency: "monthly" },
  { path: "/workshop", priority: 0.5, changeFrequency: "daily" },
  { path: "/about", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.7, changeFrequency: "monthly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const posts = await listPublishedPosts().catch(() => []);
  return [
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
      images: post.photos.slice(0, 5).map((p) => (/^https?:/.test(p.publicUrl) ? p.publicUrl : `${base}${p.publicUrl}`)),
    })),
    ...usedBikes.map((bike) => ({
      url: `${base}/used-bikes/${bike.id}`,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
  ];
}
