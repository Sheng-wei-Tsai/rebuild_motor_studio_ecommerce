import Image from "next/image";
import Link from "next/link";
import { Title } from "@/components/Title";
import type { Guide } from "@/lib/guides";
import { DayStamp } from "./DayStamp";
import { JournalCard } from "./JournalCard";
import { JournalMarkdown } from "./JournalMarkdown";
import { PhotoFlow } from "./PhotoFlow";
import { instagramUrl, manual, partsUsed, ratio, weave, type JournalView } from "./view";

/** One job: the best photo large, then the account of it with the photos where they belong, and the job slip beside. */
export function JournalArticle({ post, guides, more }: { post: JournalView; guides: Guide[]; more: JournalView[] }) {
  const [lead, ...photos] = post.photos;
  const parts = partsUsed(post);
  const book = manual(post);
  const instagram = instagramUrl(post);
  const pieces = weave(post.bodyMarkdown, photos);
  // the first photo to appear in each piece, counting the one at the top
  const starts = pieces.map((_, i) => 1 + pieces.slice(0, i).reduce((n, p) => n + p.photos.length, 0));
  return (
    <>
      <article className="journal-post">
        <header className="lacquer">
          <div className={`container${lead ? "" : " no-photo"}`} data-tall={lead && ratio(lead) < 1 ? "" : undefined}>
            <div className="journal-title">
              <Link className="text-link" href="/journal">回維修日誌</Link>
              <DayStamp date={post.batchDate} />
              <h1><Title>{post.title}</Title></h1>
              <p className="journal-summary">{post.summary}</p>
            </div>
            {lead && (
              <figure className="journal-figure">
                <Image src={lead.publicUrl} alt={`${post.title} 施工照片 1`} width={lead.width ?? 800} height={lead.height ?? 600} sizes="(max-width:899px) 100vw, 800px" loading="eager" fetchPriority="high" />
              </figure>
            )}
          </div>
        </header>
        <div className="enamel journal-body">
          <div className="container">
            <div className="journal-story">
              {pieces.map((piece, i) => (
                <div key={i}>
                  {piece.text && <JournalMarkdown source={piece.text} />}
                  <PhotoFlow photos={piece.photos} alt={post.title} first={starts[i]} />
                </div>
              ))}
            </div>
            <div className="journal-slip">
              <dl>
                {post.bikeModel && <div><dt>車款</dt><dd><Link href={`/journal?bike=${encodeURIComponent(post.bikeModel)}`}>{post.bikeModel}</Link></dd></div>}
                {post.serviceTags.length > 0 && (
                  <div><dt>施工項目</dt><dd className="journal-tags">{post.serviceTags.map((t) => <Link key={t} href={`/journal?tag=${encodeURIComponent(t)}`}>{t}</Link>)}</dd></div>
                )}
                {parts.length > 0 && (
                  <div><dt>使用的原廠零件</dt><dd><ul>{parts.map((p, i) => <li key={i}>{p.name}{p.partNo && <span className="figures">{p.partNo}</span>}</li>)}</ul></dd></div>
                )}
                {book && <div><dt>依據的維修手冊</dt><dd>{book.url ? <a href={book.url} target="_blank" rel="noopener noreferrer">{book.title}</a> : book.title}</dd></div>}
              </dl>
              {instagram && <p><a className="text-link" href={instagram} target="_blank" rel="noopener noreferrer">在 Instagram 看這篇</a></p>}
              {guides.length > 0 && (
                <aside className="journal-guides" aria-labelledby="journal-guides">
                  <h2 id="journal-guides">相關天母保養指南</h2>
                  <ul>{guides.map((g) => <li key={g.slug}><Link href={`/guide/${g.slug}`}>{g.title}</Link></li>)}</ul>
                </aside>
              )}
              {lead && <p className="journal-facts">照片已移除 GPS 與拍攝資訊，並於發布前確認未露出車牌與人臉。</p>}
            </div>
          </div>
        </div>
      </article>
      {more.length > 0 && (
        <section className="enamel journal journal-next" aria-labelledby="journal-next">
          <div className="container">
            <h2 id="journal-next">其他施工紀錄</h2>
            <div className="journal-grid">{more.map((p) => <JournalCard key={p.id} post={p} />)}</div>
          </div>
        </section>
      )}
    </>
  );
}
