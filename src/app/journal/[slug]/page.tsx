import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { JournalArticle } from "@/components/journal/JournalArticle";
import { JournalCta } from "@/components/journal/JournalCta";
import { JournalUnavailable } from "@/components/journal/JournalUnavailable";
import { brandOf } from "@/components/journal/view";
import { relatedGuides } from "@/lib/guides";
import { shareImage } from "@/lib/journal/photo-jpeg";
import { getPublishedPostBySlug, listPublishedPosts } from "@/lib/journal/store";
import { siteUrl } from "@/lib/site";
import { buildLocalBusinessSchema } from "@/lib/seo";
import "../journal.css";

export const dynamic = "force-dynamic";

// Share a single bounded read between metadata and rendering. Only null means absent.
const readPost = cache((slug: string) => getPublishedPostBySlug(slug).catch(() => undefined));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await readPost(slug);
  if (post === undefined) return { title: "日誌暫時無法讀取" };
  if (!post) return { title: "找不到這篇維修日誌", robots: { index: false } };
  const title = `${post.title}｜天母好發達車業維修日誌`;
  return {
    title: { absolute: title },
    description: post.summary,
    alternates: paired(`/journal/${post.slug}`),
    openGraph: {
      title,
      description: post.summary,
      type: "article",
      locale: "zh_TW",
      publishedTime: post.publishedAt ?? undefined,
      images: post.photos[0] ? [shareImage(post.photos[0])] : ["/assets/original-logo.png"],
    },
  };
}

function absolute(url: string, base: string) {
  return /^https?:\/\//.test(url) ? url : `${base}${url}`;
}

export default async function JournalPost({ params }: Props) {
  const { slug } = await params;
  const post = await readPost(slug);
  if (post === undefined) return (
    <JournalUnavailable />
  );
  if (!post) notFound();
  const base = siteUrl();
  const shop = buildLocalBusinessSchema();
  const business = {
    ...shop,
    image: absolute(shop.image, base),
    url: base,
  };
  const guides = relatedGuides(post);
  // The same make first, then the newest. The article stands without them.
  const brand = brandOf(post.bikeModel);
  const others = (await listPublishedPosts().catch(() => [])).filter((p) => p.id !== post.id);
  const alike = (p: (typeof others)[number]) => Number(Boolean(brand) && brandOf(p.bikeModel) === brand);
  const more = others.sort((a, b) => alike(b) - alike(a)).slice(0, 3);
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.summary,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    inLanguage: "zh-Hant-TW",
    mainEntityOfPage: `${base}/journal/${post.slug}`,
    image: post.photos.map((p) => absolute(p.publicUrl, base)),
    keywords: ["天母機車行", "士林機車行", "好發達車業", post.bikeModel, ...post.serviceTags].filter(Boolean).join(","),
    about: post.serviceTags,
    author: business,
    publisher: business,
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <JournalArticle post={post} guides={guides} more={more} />
      <JournalCta />
    </>
  );
}
