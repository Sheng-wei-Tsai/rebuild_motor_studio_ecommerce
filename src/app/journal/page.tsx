import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Title } from "@/components/Title";
import { LetteredHeading } from "@/components/Lettering";
import { DayStamp } from "@/components/journal/DayStamp";
import { JournalCta } from "@/components/journal/JournalCta";
import { JournalUnavailable } from "@/components/journal/JournalUnavailable";
import { listPublishedPosts } from "@/lib/journal/store";
import "./journal.css";

// Newly published LINE / Shortcut posts must show up immediately.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "維修日誌｜天母機車行施工紀錄",
  description:
    "好發達車業維修日誌：天母、士林在地機車行的每日施工紀錄，包含大保養、換機油、傳動清潔、煞車與化油器整理，以實拍照片記錄每一台車。",
  alternates: { canonical: "/journal" },
  openGraph: {
    title: "維修日誌｜天母好發達車業",
    description: "天母、士林在地機車行的每日施工紀錄。",
    type: "website",
    locale: "zh_TW",
  },
};

export default async function JournalPage({ searchParams }: { searchParams: Promise<{ tag?: string }> }) {
  const { tag } = await searchParams;
  const posts = await listPublishedPosts().catch(() => null);
  if (!posts) return (
    <JournalUnavailable />
  );
  const tags = [...new Set(posts.flatMap((p) => p.serviceTags))];
  const active = tag && tags.includes(tag) ? tag : undefined;
  const shown = active ? posts.filter((p) => p.serviceTags.includes(active)) : posts;
  return (
    <>
      <section className="wall lit journal-head">
        <div className="container">
          <LetteredHeading id="journal" text="今天，在天母修了什麼" />
          <div>
            <p>師傅收工前用手機拍下的施工紀錄。每張照片上線前都已移除 GPS 定位，並確認未露出車牌與人臉。</p>
            <p>想先查資料，可以看<Link href="/guide">保養指南</Link>或做<Link href="/check">車況快篩</Link>。</p>
          </div>
        </div>
      </section>

      <section className="enamel journal">
        <div className="container">
          {tags.length > 0 && (
            <nav className="pick-links" aria-label="依工項篩選">
              <Link href="/journal" scroll={false} aria-current={!active ? "page" : undefined}>
                全部
              </Link>
              {tags.map((t) => (
                <Link key={t} href={`/journal?tag=${encodeURIComponent(t)}`} scroll={false} aria-current={active === t ? "page" : undefined}>
                  {t}
                </Link>
              ))}
            </nav>
          )}
          {shown.length === 0 ? (
            <p>目前還沒有公開的維修日誌。</p>
          ) : (
            <ul className="journal-days">
              {shown.map((post, i) => (
                <li key={post.id}>
                  <Link className="journal-card" href={`/journal/${post.slug}`}>
                    <DayStamp date={post.batchDate} />
                    <div>
                      {/* The rest of the title repeats the shop name for search results. */}
                      <h2><Title>{post.title.split("｜")[0]}</Title></h2>
                      <p>{post.summary}</p>
                      <p className="journal-facts">{[post.bikeModel, ...post.serviceTags, `${post.photos.length} 張照片`].filter(Boolean).join("、")}</p>
                    </div>
                    {post.photos[0] ? (
                      <Image src={post.photos[0].publicUrl} alt="" width={post.photos[0].width ?? 800} height={post.photos[0].height ?? 600} unoptimized loading={i ? "lazy" : "eager"} />
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <JournalCta />
    </>
  );
}
