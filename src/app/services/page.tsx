import { paired } from "@/lib/languages";
import { ServiceRail } from "@/components/ServiceRail";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { opened } from "@/components/chest/pictures";
import { LetteredHeading } from "@/components/Lettering";
import { ShopPhoto } from "@/components/Photos";
import { Stockroom } from "@/components/stockroom/Stockroom";
import { chestDrawers } from "@/lib/chest";
import { shopPhotos } from "@/lib/photos";
import "./services.css";

export const metadata: Metadata = {
  alternates: paired("/services"),
  title: "服務項目",
  description: "好發達車業提供機車保養、維修、排氣定檢、道路救援、二手車買賣與老偉士專修。",
};

// The owner's own photos, beside the two jobs they show.
const photos: Record<string, { photo: (typeof shopPhotos)[keyof typeof shopPhotos]; caption: string }> = {
  "emission-test": { photo: shopPhotos.bay, caption: "店內的排氣檢驗設備與工作區。" },
  "vespa-specialist": { photo: shopPhotos.exhaust, caption: "師傅在店裡修偉士牌。" },
};

export default function ServicesPage() {
  return (
    <>
      <section className="wall lit services-head">
        <div className="container page-head">
          <LetteredHeading id="services" text="服務項目" />
          <div>
            <p>從通勤車保養到老車整修，全品牌均可服務。所列時間為預估，費用於檢查車況後報價。</p>
            <p>不確定該做哪一項？先看<Link href="/guide">天母騎士的保養指南</Link>，或用<Link href="/check">車款規格與症狀快篩</Link>找方向。</p>
          </div>
        </div>
      </section>
      <ServiceRail />
      {/* The whole chest with every drawer out: same order, same tools as on the home page. */}
      <div className="lacquer trays">
        {chestDrawers.map((d, i) => {
          const single = d.services.length === 1;
          const extra = photos[d.id];
          return (
            <section key={d.id} id={d.id} className={extra ? "tray has-photo" : "tray"} aria-labelledby={`${d.id}-name`}>
              <Image className="tray-picture" src={opened[d.id as keyof typeof opened].wide} alt=""
                sizes="(max-width: 899px) 100vw, 52vw" loading={i ? "lazy" : "eager"} />
              <div className="tray-text">
                <h2 id={`${d.id}-name`}>{d.name}</h2>
                {d.services.map((s) => (
                  <div className="tray-service" key={s.id} id={single ? undefined : s.id}>
                    {!single && <h3>{s.plainName}</h3>}
                    <p>{s.description}</p>
                    <p className="figures"><span>{s.duration}</span><span>{s.price}</span></p>
                    <Link className={single ? "button" : "button button-plain"} href={`/booking?service=${s.id}`}>預約{s.plainName}</Link>
                  </div>
                ))}
                <p className="tray-tools">抽屜裡：{d.tools.map((t) => t.name).join("、")}。</p>
              </div>
              {extra && (
                <figure className="photo">
                  <ShopPhoto photo={extra.photo} sizes="(max-width:899px) 70vw, 280px" />
                  <figcaption>{extra.caption}</figcaption>
                </figure>
              )}
            </section>
          );
        })}
        <p className="container trays-note">抽屜與工具為 3D 示意圖，非本店實際工具的照片。</p>
      </div>
      <Stockroom />
    </>
  );
}
