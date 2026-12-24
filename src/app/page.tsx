import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { ChestStage } from "@/components/chest/ChestStage";
import { GoogleReviewsSection } from "@/components/GoogleReviewsSection";
import { WrenchBench } from "@/components/home/Instruments";
import { Wipe } from "@/components/home/Wipe";
import { Lettering } from "@/components/Lettering";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { ShopPhoto } from "@/components/Photos";
import { cases } from "@/lib/cases-data";
import { shopInfo } from "@/lib/data";
import { directionsUrl } from "@/lib/hours";
import lettering from "@/lib/lettering.json";
import { casePhoto, shopPhotos } from "@/lib/photos";
import "./home.css";

// Keeps the page static while refreshing the live Google rating every hour.
export const revalidate = 3600;

const carburetor = cases.find((c) => c.id === "carburetor-maintenance")!;
const vespa = cases.find((c) => c.id === "vespa-gts300-major-service")!;
const others = cases.filter((c) => c !== carburetor && c !== vespa);

const machines = [
  { id: "changer", name: "電動拆胎機", note: "轉盤夾住鋼圈，拆裝頭把胎唇一圈翻出來，不必用撬棒硬扳，鋼圈不容易刮傷。", width: 1200, height: 1200 },
  { id: "lift", name: "機車升降台", note: "整台車升到順手的高度，底盤和輪子看得到也碰得到。", width: 1400, height: 1050 },
  { id: "balancer", name: "車輪平衡機", note: "轉動輪子，量出哪一側偏重，再貼上配重，跑快時車頭才不抖。", width: 1200, height: 1200 },
];

function HomeTitle() {
  const { home, "home-tall": tall } = lettering;
  const { props } = getImageProps({ src: "/lettering/home-tall.svg", alt: "", width: tall.w, height: tall.h, loading: "eager", fetchPriority: "high" });
  return (
    <h1>
      <span className="vh">天母機車維修保養＆排氣定檢站</span>
      <picture>
        <source media="(min-width: 900px)" srcSet="/lettering/home.svg" width={home.w} height={home.h} />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
        <img className="lettering" {...props} />
      </picture>
    </h1>
  );
}

/** The address as the enamel number plate beside a Taiwanese front door. Opens directions. */
function AddressPlate() {
  const [, district, road, number] = shopInfo.addressCn.match(/^(.+區)(.+巷)(\d+)號$/)!;
  return (
    <a className="plate" href={directionsUrl} target="_blank" rel="noopener noreferrer" aria-label={`${shopInfo.addressCn}，開啟地圖`}>
      <span className="plate-road"><small>{district}</small>{road}</span>
      <span className="plate-number">{number}<small>號</small></span>
    </a>
  );
}

export default function HomePage() {
  return (
    <>
      <section className="stage wall walk-from">
        <div className="stage-wall walk-cam">
          <div className="stage-title">
            <HomeTitle />
            <div className="stage-actions">
              <TrackedLink className="button" event="booking_click" href="/booking">預約進廠</TrackedLink>
              <TrackedLink className="button button-call" event="booking_click" href={shopInfo.telHref}>打電話</TrackedLink>
              <AddressPlate />
            </div>
          </div>
        </div>
        <ChestStage />
      </section>

      <section className="enamel carburetor" aria-labelledby="carburetor">
        <div className="container">
          <div className="carburetor-text">
            <h2 id="carburetor"><span className="phrase">閒置五年的</span><span className="phrase">化油器</span></h2>
            <p>長期停放，油道堵塞，浮筒室積滿油垢。完整拆解後超音波清洗，更換油嘴與浮筒針，重新調整混合比，恢復正常怠速。</p>
            <p className="wipe-hint">用手指或滑鼠把它擦乾淨。</p>
            <p><Link className="text-link" href={`/cases?work=${carburetor.id}`}>看這台車的 {carburetor.images.length} 張照片</Link></p>
            <p className="fine">兩張都是本店的施工照片，只轉正角度並去除背景。</p>
          </div>
          <Wipe before={`/cases/${carburetor.id}/bowl-before.webp`} after={`/cases/${carburetor.id}/bowl-after.webp`} width={550} height={538} />
        </div>
      </section>

      <section className="precision" aria-labelledby="precision">
        <div className="container precision-head">
          <h2 id="precision"><span className="vh">咬得準，鎖得對</span><Lettering id="snapon" /></h2>
          <div>
            <Image src="/brand/snap-on.svg" alt="Snap-on" width={161} height={29} unoptimized />
            <p>店內使用 Snap-on 美國專業工具。工具的精度，最後都落在車上的每一顆螺絲：咬合要準，螺絲頭才不受傷；扭力要對，鎖上的零件才不鬆、不裂。</p>
          </div>
          <figure className="photo">
            <ShopPhoto photo={casePhoto(vespa.featured[0], "師傅手持 Snap-on 工具，軟管接在偉士牌車身的引擎室")} sizes="(max-width:899px) 90vw, 330px" />
            <figcaption>偉士牌 GTS300 大保養，使用中的 Snap-on 工具。</figcaption>
          </figure>
        </div>
        <WrenchBench />
        <div className="machines">
          <h3><span className="phrase">換輪胎、做平衡、</span><span className="phrase">把車升起來，</span><span className="phrase">各有專用的機器</span></h3>
          <Image className="machines-all" src="/tools/machines.webp" alt="" width={2800} height={1213} sizes="100vw" />
          <ul>
            {machines.map((m) => (
              <li key={m.id}>
                <Image src={`/tools/${m.id}.webp`} alt="" width={m.width} height={m.height} sizes="(max-width:899px) 100vw, 10px" />
                <strong>{m.name}</strong> {m.note}
              </li>
            ))}
          </ul>
          <p className="fine">工具與機器都是 3D 示意圖，依原廠公開資料繪製，不是本店機器的照片，外觀依型號而異。Snap-on 是 Snap-on Incorporated 的商標。</p>
        </div>
      </section>

      <section className="lacquer jobs" aria-labelledby="jobs">
        <div className="container">
          <Link className="jobs-lead" href="/cases">
            <ShopPhoto photo={casePhoto(vespa.featured[1], "拆開的普利盤，普利珠一顆顆排在槽裡")} sizes="(max-width:899px) 100vw, 760px" />
            <h2 id="jobs">一次大保養，{vespa.images.length} 張照片</h2>
            <span>一格一格，跟著師傅看完偉士牌 GTS300</span>
          </Link>
          <ul className="fronts">
            {others.map((c) => (
              <li key={c.id}><Link className="front" href={`/cases?work=${c.id}`}>{c.title}<small className="figures">{c.date.slice(0, 7).replace("-", "/")}</small></Link></li>
            ))}
            <li><Link className="front" href="/journal">維修日誌</Link></li>
          </ul>
        </div>
      </section>

      <section className="wall motto" aria-labelledby="motto">
        <div className="container">
          <ShopPhoto photo={shopPhotos.bench} sizes="(max-width:899px) 100vw, 480px" />
          <div>
            <h2 id="motto"><span className="vh">{shopInfo.mottoCn}</span><Lettering id="motto" /></h2>
            <p>{shopInfo.founderHistory}</p>
            <Link className="text-link" href="/about">關於好發達</Link>
          </div>
        </div>
      </section>

      <section className="steel more" aria-label="其他服務">
        <ul className="container fronts">
          <li><Link className="front" href="/check">車況快篩<small>從車款與症狀，找可能的原因</small></Link></li>
          <li><Link className="front" href="/guide">保養指南<small>什麼時候該換，換了什麼</small></Link></li>
          <li><Link className="front" href="/used-bikes">二手車與老偉士詢問<small>收購、寄售與看車</small></Link></li>
          <li><Link className="front" href="/new">新車<small>三陽、光陽、山葉</small></Link></li>
        </ul>
      </section>
      <GoogleReviewsSection />
    </>
  );
}
