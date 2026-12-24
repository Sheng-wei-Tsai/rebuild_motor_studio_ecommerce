import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/line/client";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/post"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
