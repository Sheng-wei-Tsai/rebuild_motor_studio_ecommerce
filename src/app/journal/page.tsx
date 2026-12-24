import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { JournalCta } from "@/components/journal/JournalCta";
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
    <section className="section container">
      <h1>日誌暫時無法讀取</h1>
      <p>請稍後再試。需要安排維修嗎？</p>
      <Link className="button" href="/booking">預約進廠 →</Link>
    </section>
  );
  const tags = [...new Set(posts.flatMap((p) => p.serviceTags))];
  const active = tag && tags.includes(tag) ? tag : undefined;
  const shown = active ? posts.filter((p) => p.serviceTags.includes(active)) : posts;
  return (
    <>
      <section className="section journal-hero">
        <div className="container">
          <div className="eyebrow" style={{ color: "var(--brass)" }}>
            Workshop Journal · 維修日誌
          </div>
          <h1 className="display">今天，在天母修了什麼</h1>
          <p className="lead">
            師傅收工前用手機拍下的施工紀錄。每張照片上線前都已移除 GPS 定位，並確認未露出車牌與人臉。
          </p>
          <Link className="journal-back" href="/guide" style={{ margin: "14px 0 0" }}>
            看天母保養指南 →
          </Link>{" "}
          <Link className="journal-back" href="/check" style={{ margin: "14px 0 0 18px" }}>
            車況快篩 →
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {tags.length > 0 && (
            <nav className="journal-tags" aria-label="依工項篩選">
              <Link href="/journal" aria-current={!active ? "page" : undefined}>
                全部
              </Link>
              {tags.map((t) => (
                <Link key={t} href={`/journal?tag=${encodeURIComponent(t)}`} aria-current={active === t ? "page" : undefined}>
                  {t}
                </Link>
              ))}
            </nav>
          )}
          {shown.length === 0 ? (
            <p className="journal-empty">目前還沒有公開的維修日誌。</p>
          ) : (
            <ul className="journal-grid">
              {shown.map((post) => (
                <li key={post.id}>
                  <Link className="journal-card" href={`/journal/${post.slug}`}>
                    <div className="journal-card-cover">
                      {post.photos[0] ? (
                        <Image
                          src={post.photos[0].publicUrl}
                          alt={post.title}
                          fill
                          unoptimized
                          sizes="(max-width: 760px) 100vw, 400px"
                          style={{ objectFit: "cover" }}
                        />
                      ) : null}
                      {post.bikeModel ? <span className="journal-badge">{post.bikeModel}</span> : null}
                    </div>
                    <div className="journal-card-body">
                      <div className="journal-meta">
                        <time dateTime={post.batchDate}>{post.batchDate}</time>
                        <span>{post.photos.length} 張照片</span>
                      </div>
                      <h2>{post.title}</h2>
                      <p>{post.summary}</p>
                      {post.serviceTags.length > 0 && (
                        <div className="journal-chips">
                          {post.serviceTags.map((t) => (
                            <span key={t}>{t}</span>
                          ))}
                        </div>
                      )}
                    </div>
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
