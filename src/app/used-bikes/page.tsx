import type { Metadata } from "next";
import Link from "next/link";
import { BikeCard } from "@/components/BikeCard";
import { EvidenceGrid } from "@/components/home/EvidenceGrid";
import { cases } from "@/lib/cases-data";
import { brands, shopInfo, usedBikes } from "@/lib/data";

export const metadata: Metadata = {
  title: "二手車與老偉士詢問",
  description: "好發達車業二手車庫存請洽門市，老偉士整修可看真實施工紀錄並預約現場估價。",
};

// Vespa work first, then the other restoration records. Text comes from cases-data as is.
const evidence = [...cases]
  .sort((a, b) => Number(b.category === "vespa-gts300") - Number(a.category === "vespa-gts300"))
  .slice(0, 4);

export default function UsedBikesPage() {
  const stocked = brands.filter((brand) => usedBikes.some((bike) => bike.brand === brand.name));
  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Used Bikes · 二手車</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>二手好車</h1>
          {usedBikes.length ? (
            <>
              <p className="lead">以下為門市確認過的車輛。看車前請先來電，確認車輛還在店裡。</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                <span className="chip">全部 {usedBikes.length}</span>
                {stocked.map((brand) => <span className="chip" key={brand.id}>{brand.name}</span>)}
              </div>
            </>
          ) : (
            <>
              <p className="lead">目前庫存請洽門市。告訴我們想找的車款、年份與預算，由門市回覆是否有合適的車。</p>
              <div className="hero-actions">
                <a className="button button-red" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
                <Link className="button button-ghost" href="/booking?service=used-bike-trade">整理買賣需求</Link>
              </div>
            </>
          )}
        </div>
      </section>
      {usedBikes.length > 0 && (
        <section className="section">
          <div className="container grid grid-3">
            {usedBikes.map((bike) => <BikeCard key={bike.id} bike={bike} />)}
          </div>
        </section>
      )}
      <EvidenceGrid cases={evidence} />
      <section className="section">
        <div className="container">
          <div className="eyebrow">Vespa Specialist · 老偉士專修</div>
          <h2 className="display" style={{ fontSize: "clamp(2rem, 4vw, 3rem)", margin: "0.5rem 0" }}>家裡有一台老偉士？</h2>
          <p className="lead">整車翻修、鈑金、烤漆與機械重整，都先看過實車再報價。</p>
          <div className="hero-actions">
            <Link className="button button-red" href="/booking?service=vespa-specialist">詢問老偉士整修</Link>
            <Link className="button button-ghost" href="/guide/vespa-classic-repair-taipei">先看老偉士整修指南</Link>
          </div>
        </div>
      </section>
    </>
  );
}
