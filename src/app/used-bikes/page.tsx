import type { Metadata } from "next";
import Link from "next/link";
import { LetteredHeading } from "@/components/Lettering";
import { ShopPhoto } from "@/components/Photos";
import { BikeCard } from "@/components/BikeCard";
import { cases } from "@/lib/cases-data";
import { shopInfo } from "@/lib/data";
import { shopPhotos } from "@/lib/photos";
import { listPublicVehicles } from "@/lib/vehicles/store";
import "./used-bikes.css";

// A bike posted or sold a moment ago must show at once.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates:{canonical:"/used-bikes",languages:{en:"/en/used-bikes","zh-Hant":"/used-bikes"}},
  title: "二手車與老偉士詢問",
  description: "好發達車業二手車庫存請洽門市，老偉士整修可看真實施工紀錄並預約現場估價。",
};

const vespaWork = cases.filter((c) => c.category === "vespa-gts300");

export default async function UsedBikesPage() {
  // Without an answer from the database the page says to ask the shop, which is true either way.
  const all = await listPublicVehicles("used").catch(() => []);
  const bikes = all.filter((b) => !b.sold);
  const sold = all.filter((b) => b.sold);
  return (
    <>
      <section className="wall lit bay">
        <div className="container">
          <LetteredHeading id="used" text="二手車" />
          <div>
            <Link className="text-link" href="/trade">買賣過戶清單與中英問句 →</Link>
            {bikes.length ? (
              <>
                <p>店裡現在有 {bikes.length} 台。看車前請先來電，確認車還在。有車要賣，也可以先說車型、年份和里程。</p>
                <div className="button-row">
                  <a className="button button-call" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
                  <Link className="button button-plain" href="/booking?service=used-bike-trade">我有車要賣</Link>
                </div>
              </>
            ) : (
              <>
                <p>目前庫存請洽門市。告訴我們想找的車款、年份與預算，由門市回覆是否有合適的車。有車要賣，也可以先說車型、年份和里程。</p>
                <div className="button-row">
                  <a className="button button-call" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
                  <Link className="button button-plain" href="/booking?service=used-bike-trade">整理買賣需求</Link>
                </div>
              </>
            )}
          </div>
        </div>
        {/* An empty, marked-out parking bay: there is nothing on sale here that the shop has not confirmed. */}
        {!bikes.length && (
          <svg className="bay-floor" viewBox="0 0 1440 300" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
            <path d="M0 0h1440v300H0z" fill="#4b4c4d" />
            <path d="M0 0h1440v26H0z" fill="#00000038" />
            <g fill="#e9e6dc" opacity=".88">
              <path d="M452 46h18L352 300h-32zM970 46h18l132 254h-32zM452 46h536l5 9H448z" />
              <path d="M205 46h16L28 300H-8zM1219 46h16l213 254h-36z" opacity=".5" />
              {/* road lettering, flattened the way it looks from a rider's height */}
              <text transform="translate(720 166) scale(1.32 .62)" textAnchor="middle">留給</text>
              <text transform="translate(720 276) scale(1.62 .8)" textAnchor="middle">下一台</text>
            </g>
          </svg>
        )}
      </section>
      {bikes.length > 0 && (
        <section className="enamel bikes-sale" aria-label="二手車列表">
          <div className="container"><ul className="bike-list">{bikes.map((bike, i) => <BikeCard key={bike.id} bike={bike} large={i === 0} />)}</ul></div>
        </section>
      )}
      {sold.length > 0 && (
        <section className="enamel bikes-sale bikes-sold" aria-labelledby="sold">
          <div className="container">
            <h2 id="sold">最近售出</h2>
            <ul className="bike-list">{sold.map((bike) => <BikeCard key={bike.id} bike={bike} />)}</ul>
          </div>
        </section>
      )}
      <section className="lacquer old-vespa" aria-labelledby="old-vespa">
        <div className="container">
          <ShopPhoto photo={shopPhotos.exhaust} sizes="(max-width:899px) 100vw, 560px" />
          <div>
            <h2 id="old-vespa"><span className="phrase">家裡有一台</span><span className="phrase">老偉士？</span></h2>
            <p>整車翻修、鈑金、烤漆與機械重整，都先看過實車再報價。</p>
            <div className="button-row">
              <Link className="button" href="/booking?service=vespa-specialist">詢問老偉士整修</Link>
            </div>
            <ul className="fronts">
              {vespaWork.map((c) => (
                <li key={c.id}><Link className="front" href={`/cases?work=${c.id}`}>{c.title}<small>{c.images.length} 張施工照片</small></Link></li>
              ))}
              <li><Link className="front" href="/guide/vespa-classic-repair-taipei">老偉士整修指南</Link></li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
