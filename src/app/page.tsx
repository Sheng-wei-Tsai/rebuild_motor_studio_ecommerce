import Link from "next/link";
import { GoogleReviewsSection } from "@/components/GoogleReviewsSection";
import { ShopPhoto } from "@/components/Photos";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { cases } from "@/lib/cases-data";
import { services, shopInfo } from "@/lib/data";
import { directionsUrl } from "@/lib/hours";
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
          <h1><span className="phrase">天母機車維修保養</span> <span className="phrase">與排氣定檢站</span></h1>
          <p>各廠牌機車保養與維修，並承接老偉士、二行程整修。費用於檢查車況後報價。</p>
          <p className="home-address"><a href={directionsUrl} target="_blank" rel="noopener noreferrer">{shopInfo.addressCn}</a></p>
          <div className="home-actions">
            <TrackedLink className="button" event="booking_click" href="/booking">預約進廠</TrackedLink>
            <TrackedLink className="button button-call" event="booking_click" href={shopInfo.telHref}>打電話</TrackedLink>
          </div>
        </div>
        <ShopPhoto photo={shopPhotos.lift} sizes="(max-width:899px) 100vw, 640px" loading="eager" />
      </section>

      <section className="container block home-services" aria-labelledby="home-services">
        <div>
          <h2 id="home-services">服務項目</h2>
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
          <Link className="text-link" href="/services">查看全部服務</Link>
        </div>
        <figure className="photo">
          <ShopPhoto photo={shopPhotos.bench} sizes="(max-width:899px) 90vw, 400px" />
          <figcaption>店內工作台與工具櫃。</figcaption>
        </figure>
      </section>

      <section className="block floor" aria-labelledby="home-work">
        <div className="container">
          <h2 id="home-work"><span className="title">施工案例：<wbr />閒置五年的化油器</span></h2>
          <div className="home-pair">
            {[["03", "清洗前：浮筒室積碳"], ["05", "清洗後"]].map(([n, caption]) => (
              <figure className="photo" key={n}>
                <ShopPhoto photo={casePhoto(`/cases/${carburetor.id}/${n}.jpg`, caption)} sizes="(max-width:699px) 100vw, 600px" />
                <figcaption>{caption}</figcaption>
              </figure>
            ))}
          </div>
          <p className="home-story">{carburetor.description}</p>
          <Link className="text-link" href={`/cases?work=${carburetor.id}`}>看這台車的 {carburetor.images.length} 張照片</Link>
          <h3>其他案例</h3>
          <ul className="home-jobs">
            {others.map((c) => {
              const p = casePhoto(c.featured[0], "");
              return (
                <li key={c.id}>
                  <Link href={`/cases?work=${c.id}`}>
                    <ShopPhoto photo={p} sizes="(max-width:699px) 45vw, 280px" />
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
          <h2>不確定車子哪裡有問題？</h2>
          <p>選擇車款與症狀，查看可能原因、進廠檢查重點與原廠手冊的耗材規格。</p>
          <p><Link className="text-link" href="/check">使用車況快篩</Link></p>
          <p><Link className="text-link" href="/guide">閱讀保養指南</Link></p>
        </div>
        <div>
          <h2>新車與二手車</h2>
          <p>新車有三陽、光陽、山葉。二手車庫存與車輛收購，請來電洽詢。</p>
          <p><Link className="text-link" href="/new">看新車款式</Link></p>
          <p><Link className="text-link" href="/used-bikes">二手車與老偉士詢問</Link></p>
        </div>
      </section>
      <GoogleReviewsSection />
    </>
  );
}
