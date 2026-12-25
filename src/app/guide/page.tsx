import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import Link from "next/link";
import { Title } from "@/components/Title";
import { LetteredHeading } from "@/components/Lettering";
import { JournalCta } from "@/components/journal/JournalCta";
import { GUIDES, GUIDE_CATEGORIES } from "@/lib/guides";
import "./guide.css";

export const metadata: Metadata = {
  title: "保養指南｜天母・士林機車保養與維修",
  description:
    "天母、士林騎士的機車保養指南：排氣定檢、勁戰與迪爵保養、老偉士牌專修、發不動檢查清單與 10,000 公里大保養，附台灣官方手冊料號對照。",
  keywords: ["天母機車行", "士林機車行", "台北機車保養", "天母機車保養"],
  alternates: paired("/guide"),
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
  return (
    <>
      <section className="wall lit guide-top">
        <div className="container">
          <LetteredHeading id="guide" text="天母騎士的保養指南" />
          <div>
            <p>什麼時候該檢查、該看哪裡、料號怎麼對。車款規格取自台灣官方手冊，每一筆都附出處。</p>
            <p>不確定哪裡有問題，先用<Link href="/check">車況快篩</Link>。怕忘記時間，就把下次保養和定檢存進<Link href="/care">保養行事曆</Link>。</p>
          </div>
        </div>
      </section>
      <section className="enamel guide-index">
        <div className="container">
        <nav className="pick-links" aria-label="依主題篩選">
          <Link href="/guide" scroll={false} aria-current={!active ? "page" : undefined}>
            全部
          </Link>
          {GUIDE_CATEGORIES.map((c) => (
            <Link key={c} href={`/guide?category=${encodeURIComponent(c)}`} scroll={false} aria-current={active === c ? "page" : undefined}>
              {c}
            </Link>
          ))}
        </nav>
        {GUIDE_CATEGORIES.filter((c) => !active || c === active).map((c) => (
          <section key={c} aria-label={c}>
            <h2>{c}</h2>
            <ul>
              {GUIDES.filter((g) => g.category === c).map((g) => (
                <li key={g.slug}>
                  <Link className="guide-card" href={`/guide/${g.slug}`}>
                    <strong>{g.badge}</strong>
                    <span>
                      <b><Title>{g.title.replace("｜", "：")}</Title></b>
                      <span>{g.description}</span>
                      {g.parts ? <span className="guide-has-parts">附台灣官方料號</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        </div>
      </section>
      <JournalCta />
    </>
  );
}
