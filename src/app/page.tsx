import Link from "next/link";
import { GoogleReviewsSection } from "@/components/GoogleReviewsSection";
import { PhotoRow, ShopPhoto } from "@/components/Photos";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { cases } from "@/lib/cases-data";
import { services, shopInfo } from "@/lib/data";
import { casePhoto, shopPhotos } from "@/lib/photos";
import "./home.css";

// Keeps the page static while refreshing the live Google rating every hour.
export const revalidate = 3600;

const board = ["maintenance", "repair", "emission-test", "vespa-specialist", "two-stroke-overhaul", "roadside"]
  .flatMap((id) => services.find((s) => s.id === id) ?? []);
const carburetor = cases.find((c) => c.id === "carburetor-maintenance")!;
const others = cases.filter((c) => c !== carburetor);

export default function HomePage() {
  return (
    <>
      <section className="container home-top">
        <div>
          <h1><span className="phrase">保養、修車、驗排氣</span> <span className="phrase">在天母東路8巷99號</span></h1>
          <p>各廠牌機車都修，老偉士和二行程也收。價錢看過車再報。</p>
        </div>
        <div className="home-actions">
          <TrackedLink className="button button-call" event="booking_click" href={shopInfo.telHref}>打電話</TrackedLink>
          <TrackedLink className="button" event="booking_click" href="/booking">預約進廠</TrackedLink>
        </div>
      </section>
      <PhotoRow className="home-strip" eager photos={[shopPhotos.door, shopPhotos.lift, shopPhotos.bench]} sizes="(max-width:699px) 100vw, 40vw" />

      <section className="container block home-services" aria-labelledby="home-services">
        <div>
          <h2 id="home-services">店裡做這些</h2>
          <ul className="home-board">
            {board.map((s) => (
              <li key={s.id}>
                <Link href={`/booking?service=${s.id}`}>
                  <strong>{s.plainName}</strong>
                  <span className="figures">{s.duration}</span>
                  <small>{s.description}</small>
                </Link>
              </li>
            ))}
          </ul>
          <Link className="text-link" href="/services">托運、強制險和其他服務</Link>
        </div>
        <figure className="photo">
          <ShopPhoto photo={shopPhotos.plaque} sizes="(max-width:899px) 90vw, 400px" />
          <figcaption>台北市環保局委託的機車排氣檢驗站。</figcaption>
        </figure>
      </section>

      <section className="block floor" aria-labelledby="home-work">
        <div className="container">
          <h2 id="home-work"><span className="title">停了五年的車，<wbr />化油器拆開是這樣</span></h2>
          <div className="home-pair">
            {[["03", "清洗前，浮筒室裡都是積碳"], ["05", "拆解清洗後的同一個零件"]].map(([n, caption]) => (
              <figure className="photo" key={n}>
                <ShopPhoto photo={casePhoto(`/cases/${carburetor.id}/${n}.jpg`, caption)} sizes="(max-width:699px) 100vw, 600px" />
                <figcaption>{caption}</figcaption>
              </figure>
            ))}
          </div>
          <p className="home-story">{carburetor.description}</p>
          <Link className="text-link" href={`/cases?work=${carburetor.id}`}>看這台車的 {carburetor.images.length} 張照片</Link>
          <h3>其他修過的車</h3>
          <ul className="home-jobs">
            {others.map((c) => {
              const p = casePhoto(c.featured[0], "");
              return (
                <li key={c.id}>
                  <Link href={`/cases?work=${c.id}`}>
                    <ShopPhoto photo={p} sizes="120px" />
                    <span>{c.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="container block home-more">
        <div>
          <h2>車子怪怪的，說不上來</h2>
          <p>選車款和症狀，先看可能的原因、師傅會檢查哪裡，還有原廠手冊的耗材規格。</p>
          <p><Link className="text-link" href="/check">做車況快篩</Link></p>
          <p><Link className="text-link" href="/guide">看保養指南</Link></p>
        </div>
        <div>
          <h2>想買車，或有車要賣</h2>
          <p>新車有三陽、光陽、山葉。二手車目前庫存請洽門市，賣車也可以先打電話來問。</p>
          <p><Link className="text-link" href="/new">看新車款式</Link></p>
          <p><Link className="text-link" href="/used-bikes">二手車與老偉士詢問</Link></p>
        </div>
      </section>
      <GoogleReviewsSection />
    </>
  );
}
