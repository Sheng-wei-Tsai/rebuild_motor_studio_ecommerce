import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TrackView, TrackedLink } from "@/components/marketing/TrackedLink";
import { Title } from "@/components/Title";
import { JournalCta, lineAddFriendUrl } from "@/components/journal/JournalCta";
import {
  GUIDES,
  PARTS_DISCLAIMER,
  buildGuideSchemas,
  getGuide,
  loadGuideParts,
  missingPartCategories,
  partsFaq,
  postsForGuide,
  type Guide,
  type PartRow,
} from "@/lib/guides";
import { shopInfo } from "@/lib/data";
import { listPublishedPosts } from "@/lib/journal/store";
import { siteUrl } from "@/lib/site";
import "../guide.css";

// Matching journal posts must show up as soon as the owner publishes them.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = getGuide((await params).slug);
  if (!guide) return { title: "找不到這篇保養指南", robots: { index: false } };
  const title = `${guide.title}｜好發達車業`;
  return {
    title: { absolute: title },
    description: guide.description,
    keywords: [...guide.keywords, "天母機車行", "士林機車行", "台北機車行", "好發達車業"],
    alternates: paired(`/guide/${guide.slug}`),
    openGraph: {
      title,
      description: guide.description,
      url: `/guide/${guide.slug}`,
      type: "article",
      locale: "zh_TW",
      images: ["/assets/original-logo.png"],
    },
  };
}

function Models({ row }: { row: PartRow }) {
  const links = row.models.map((m) => (
    <a key={m.model} href={m.url} target="_blank" rel="noopener noreferrer">
      {m.model}
    </a>
  ));
  if (links.length <= 4) return <div className="guide-models">{links}</div>;
  return (
    <details>
      <summary>
        {row.models[0].model} 等 {links.length} 個型式
      </summary>
      <div className="guide-models">{links}</div>
    </details>
  );
}

function PartsTable({ guide, rows }: { guide: Guide; rows: PartRow[] }) {
  const missing = missingPartCategories(rows);
  return (
    <section aria-labelledby="guide-parts">
      <h2 id="guide-parts">台灣官方手冊耗材對照</h2>
      <p className="guide-disclaimer">{PARTS_DISCLAIMER}</p>
      <table className="guide-parts">
        <thead>
          <tr>
            <th scope="col">項目</th>
            <th scope="col">料號／型號</th>
            <th scope="col">適用型式</th>
            <th scope="col">出處</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.item + row.partNo}>
              <td data-label="項目">
                <strong>{row.category}</strong>
                <small>{row.item}</small>
              </td>
              <td data-label="料號／型號">
                <code>{row.partNo}</code>
              </td>
              <td data-label="適用型式">
                <Models row={row} />
              </td>
              <td data-label="出處">
                {row.source}{" "}
                <a
                  className="guide-source"
                  href={row.models[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`核對資料：${row.partNo}（${row.models[0].model}）`}
                >
                  核對資料
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {guide.parts?.note ? <p className="guide-note">{guide.parts.note}</p> : null}
      {missing.length > 0 && (
        <p className="guide-note">{missing.join("、")}目前沒有已核對的官方料號，因此不列出，請到店依實車確認。</p>
      )}
    </section>
  );
}

export default async function GuidePage({ params }: Props) {
  const guide = getGuide((await params).slug);
  if (!guide) notFound();
  const lineUrl = lineAddFriendUrl();
  const [rows, published] = await Promise.all([loadGuideParts(guide), listPublishedPosts().catch(() => [])]);
  const posts = postsForGuide(guide, published);
  const faqs = [...guide.faqs, ...partsFaq(guide, rows)];
  const others = GUIDES.filter((g) => g !== guide)
    .sort((a, b) => Number(b.category === guide.category) - Number(a.category === guide.category))
    .slice(0, 3);
  return (
    <>
      {buildGuideSchemas(guide, faqs, siteUrl()).map((schema) => (
        <script
          key={schema["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
        />
      ))}
      <TrackView event="guide_view" />
      <article>
        <header className="wall lit guide-head">
          <div className="container">
          <nav className="guide-crumbs" aria-label="頁面路徑">
            <Link href="/">首頁</Link>
            <Link href="/guide">保養指南</Link>
            <span aria-current="page">{guide.badge}</span>
          </nav>
          <h1><Title>{guide.title.replace("｜", "：")}</Title></h1>
          <p>{guide.description}</p>
          <div className="guide-hero-actions button-row">
            <TrackedLink className="button" event="booking_click" href={`/booking?service=${guide.serviceId}`}>
              預約這項服務
            </TrackedLink>
            {lineUrl ? (
              <TrackedLink className="button button-plain" event="line_click" href={lineUrl} target="_blank" rel="noopener noreferrer">
                LINE 詢問
              </TrackedLink>
            ) : (
              <TrackedLink className="button button-plain" event="booking_click" href={shopInfo.telHref}>
                致電 {shopInfo.phone}
              </TrackedLink>
            )}
          </div>
          </div>
        </header>
        <div className="enamel">
          <div className="container guide-body">
            <div className="guide-text">
            {guide.sections.map((s) => (
              <section key={s.heading}>
                <h2>{s.heading}</h2>
                {s.body ? <p>{s.body}</p> : null}
                {s.list ? (
                  <ul>
                    {s.list.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}

            </div>

            <section className="guide-board" aria-labelledby="guide-checklist">
              <div className="pad">
              <h2 id="guide-checklist">檢查清單</h2>
              <dl className="guide-checklist">
                {guide.checklist.map((c) => (
                  <div key={c.when}>
                    <dt>{c.when}</dt>
                    <dd>{c.what}</dd>
                  </div>
                ))}
              </dl>
              </div>
            </section>

            {rows.length > 0 && <PartsTable guide={guide} rows={rows} />}

            <section aria-labelledby="guide-faq">
              <h2 id="guide-faq">常見問題</h2>
              {faqs.map((f) => (
                <div className="guide-faq" key={f.q}>
                  <h3>{f.q}</h3>
                  <p>{f.a}</p>
                </div>
              ))}
            </section>

            {guide.sources ? (
              <section aria-labelledby="guide-sources">
                <h2 id="guide-sources">官方資訊</h2>
                <ul>
                  {guide.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="guide-half" aria-labelledby="guide-journal">
              <h2 id="guide-journal">相關施工實拍</h2>
              {posts.length > 0 ? (
                <ul className="guide-links">
                  {posts.map((p) => (
                    <li key={p.id}>
                      <Link href={`/journal/${p.slug}`}>
                        <time dateTime={p.batchDate}>{p.batchDate}</time>
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>這個主題的施工紀錄還在累積中。</p>
              )}
              <Link className="text-link" href="/journal">
                看全部維修日誌
              </Link>
            </section>

            <section className="guide-half" aria-labelledby="guide-related">
              <h2 id="guide-related">延伸閱讀</h2>
              <ul className="guide-links">
                {others.map((g) => (
                  <li key={g.slug}>
                    <Link href={`/guide/${g.slug}`}>{g.title}</Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </article>
      <JournalCta service={guide.serviceId} />
    </>
  );
}
