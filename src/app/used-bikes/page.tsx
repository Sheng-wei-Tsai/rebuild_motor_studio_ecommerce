import type { Metadata } from "next";
import Link from "next/link";
import { ShopPhoto } from "@/components/Photos";
import { BikeCard } from "@/components/BikeCard";
import { cases } from "@/lib/cases-data";
import { shopInfo, usedBikes } from "@/lib/data";
import { casePhoto, shopPhotos } from "@/lib/photos";
import "./used-bikes.css";

export const metadata: Metadata = {
  title: "二手車與老偉士詢問",
  description: "好發達車業二手車庫存請洽門市，老偉士整修可看真實施工紀錄並預約現場估價。",
};

const vespaWork = cases.filter((c) => c.category === "vespa-gts300");

export default function UsedBikesPage() {
  return (
    <>
      <section className="container page-head">
        <h1>二手車</h1>
        {usedBikes.length ? (
          <p>以下為門市確認過的車輛。看車前請先來電，確認車輛還在店裡。</p>
        ) : (
          <>
            <p>目前庫存請洽門市。告訴我們想找的車款、年份與預算，由門市回覆是否有合適的車。有車要賣，也可以先說車型、年份和里程。</p>
            <div className="button-row">
              <a className="button button-call" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
              <Link className="button button-plain" href="/booking?service=used-bike-trade">整理買賣需求</Link>
            </div>
          </>
        )}
      </section>
      {usedBikes.length > 0 && (
        <section className="container block bike-list" aria-label="二手車列表">
          {usedBikes.map((bike) => <BikeCard key={bike.id} bike={bike} />)}
        </section>
      )}
      <section className="block floor" aria-labelledby="old-vespa">
        <div className="container old-vespa">
          <div>
            <h2 id="old-vespa">家裡有一台老偉士？</h2>
            <p>整車翻修、鈑金、烤漆與機械重整，都先看過實車再報價。</p>
            <div className="button-row">
              <Link className="button" href="/booking?service=vespa-specialist">詢問老偉士整修</Link>
            </div>
            <p><Link className="text-link" href="/guide/vespa-classic-repair-taipei">先看老偉士整修指南</Link></p>
            <h3>店裡修過的</h3>
            <ul>
              {vespaWork.map((c) => (
                <li key={c.id}>
                  <Link href={`/cases?work=${c.id}`}>
                    <ShopPhoto photo={casePhoto(c.featured[0], "")} sizes="110px" />
                    <span>{c.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <figure className="photo">
            <ShopPhoto photo={shopPhotos.exhaust} sizes="(max-width:799px) 100vw, 480px" />
            <figcaption>師傅在店裡修偉士牌。</figcaption>
          </figure>
        </div>
      </section>
    </>
  );
}
