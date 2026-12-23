import type { Metadata } from "next";
import { cache } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JournalCta } from "@/components/journal/JournalCta";
import { JournalMarkdown } from "@/components/journal/JournalMarkdown";
import { relatedGuides } from "@/lib/guides";
import { getPublishedPostBySlug } from "@/lib/journal/store";
import { siteUrl } from "@/lib/line/client";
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
  const image = post.photos[0]?.publicUrl;
  return {
    title: { absolute: title },
    description: post.summary,
    alternates: { canonical: `/journal/${post.slug}` },
    openGraph: {
      title,
      description: post.summary,
      type: "article",
      locale: "zh_TW",
      publishedTime: post.publishedAt ?? undefined,
      images: image ? [image] : ["/assets/original-logo.png"],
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
    <section className="section container">
      <h1>日誌暫時無法讀取</h1>
      <p>請稍後再試。需要安排維修嗎？</p>
      <Link className="button" href="/booking">預約進廠 →</Link>
    </section>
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
      <article>
        <header className="section journal-hero journal-post-hero">
          <div className="container">
            <Link className="journal-back" href="/journal">
              ← 維修日誌
            </Link>
            <div className="journal-meta journal-meta-light">
              <time dateTime={post.batchDate}>{post.batchDate}</time>
              {post.bikeModel ? <span>{post.bikeModel}</span> : null}
              <span>{post.photos.length} 張照片</span>
            </div>
            <h1 className="display">{post.title}</h1>
            <p className="lead">{post.summary}</p>
          </div>
        </header>
        <div className="section">
          <div className="container journal-post">
            <div className="journal-gallery">
              {post.photos.map((photo, i) => (
                <figure key={photo.id} className={i === 0 ? "journal-figure lead-photo" : "journal-figure"}>
                  <Image
                    src={photo.publicUrl}
                    alt={`${post.title} 施工照片 ${i + 1}`}
                    fill
                    unoptimized
                    priority={i === 0}
                    sizes="(max-width: 760px) 100vw, 640px"
                    style={{ objectFit: "cover" }}
                  />
                </figure>
              ))}
            </div>
            <div className="journal-notes">
              {post.serviceTags.length > 0 && (
                <div className="journal-chips" aria-label="施工項目">
                  {post.serviceTags.map((t) => (
                    <Link key={t} href={`/journal?tag=${encodeURIComponent(t)}`}>
                      {t}
                    </Link>
                  ))}
                </div>
              )}
              <JournalMarkdown source={post.bodyMarkdown} />
              {guides.length > 0 && (
                <aside className="journal-guides" aria-labelledby="journal-guides-title">
                  <h2 id="journal-guides-title">相關天母保養指南</h2>
                  <ul>
                    {guides.map((g) => (
                      <li key={g.slug}>
                        <Link href={`/guide/${g.slug}`}>{g.title}</Link>
                      </li>
                    ))}
                  </ul>
                </aside>
              )}
              <p className="journal-privacy">照片已移除 GPS 與拍攝資訊，並於發布前確認未露出車牌與人臉。</p>
            </div>
          </div>
        </div>
      </article>
      <JournalCta />
    </>
  );
}
