import type { Metadata } from "next";
import Link from "next/link";
import { JournalCta } from "@/components/journal/JournalCta";
import { GUIDES, GUIDE_CATEGORIES } from "@/lib/guides";
import "../journal/journal.css";
import "./guide.css";

export const metadata: Metadata = {
  title: "保養指南｜天母・士林機車保養與維修",
  description:
    "天母、士林騎士的機車保養指南：排氣定檢、勁戰與迪爵保養、老偉士牌專修、發不動檢查清單與 10,000 公里大保養，附台灣官方手冊料號對照。",
  keywords: ["天母機車行", "士林機車行", "台北機車保養", "天母機車保養"],
  alternates: { canonical: "/guide" },
  openGraph: {
    title: "保養指南｜天母好發達車業",
    description: "天母、士林騎士的機車保養與維修指南。",
    url: "/guide",
    type: "website",
    locale: "zh_TW",
    images: ["/assets/original-logo.png"],
  },
};

export default async function GuideIndex({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const active = GUIDE_CATEGORIES.find((c) => c === category);
  const shown = active ? GUIDES.filter((g) => g.category === active) : GUIDES;
  return (
    <>
      <section className="section journal-hero">
        <div className="container">
          <div className="eyebrow" style={{ color: "var(--brass)" }}>
            Tianmu Rider Guide · 保養指南
          </div>
          <h1 className="display">天母騎士的保養指南</h1>
          <p className="lead">什麼時候該檢查、該看哪裡、料號怎麼對。車款規格取自台灣官方手冊，每一筆都附出處。</p>
          <Link className="journal-back" href="/check" style={{ margin: "14px 0 0" }}>
            不確定哪裡有問題？用車況快篩 →
          </Link>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <nav className="journal-tags" aria-label="依主題篩選">
            <Link href="/guide" aria-current={!active ? "page" : undefined}>
              全部
            </Link>
            {GUIDE_CATEGORIES.map((c) => (
              <Link key={c} href={`/guide?category=${encodeURIComponent(c)}`} aria-current={active === c ? "page" : undefined}>
                {c}
              </Link>
            ))}
          </nav>
          <ul className="journal-grid">
            {shown.map((g) => (
              <li key={g.slug}>
                <Link className="journal-card guide-card" href={`/guide/${g.slug}`}>
                  <div className="guide-card-cover">
                    <span className="journal-badge">{g.category}</span>
                    <strong>{g.badge}</strong>
                  </div>
                  <div className="journal-card-body">
                    <h2>{g.title}</h2>
                    <p>{g.description}</p>
                    {g.parts ? (
                      <div className="journal-chips">
                        <span>附台灣官方料號</span>
                      </div>
                    ) : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <JournalCta />
    </>
  );
}
