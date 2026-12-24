import type { Metadata } from "next";
import Link from "next/link";
import { ShopPhoto } from "@/components/Photos";
import { services } from "@/lib/data";
import { shopPhotos } from "@/lib/photos";
import "./services.css";

export const metadata: Metadata = {
  title: "服務項目",
  description: "好發達車業提供機車保養、維修、排氣定檢、道路救援、二手車買賣與老偉士專修。",
};

// Grouped by why someone comes in, not by department.
const groups = [
  { id: "daily", title: "日常保養與維修", photo: shopPhotos.bay, caption: "排氣檢驗設備和工作區在同一個空間。", ids: ["maintenance", "repair", "emission-test", "roadside"] },
  { id: "old", title: "老車整修", photo: shopPhotos.exhaust, caption: "師傅在店裡修偉士牌。", ids: ["vespa-specialist", "two-stroke-overhaul"] },
  { id: "errands", title: "買賣、托運與保險", ids: ["used-bike-trade", "transport", "insurance"] },
];

export default function ServicesPage() {
  return (
    <>
      <section className="container page-head">
        <h1>服務項目</h1>
        <p>從通勤車保養到老車整修，全品牌均可服務。所列時間為預估，費用於檢查車況後報價。</p>
        <p>不確定該做哪一項？先看<Link href="/guide">天母騎士的保養指南</Link>，或用<Link href="/check">車款規格與症狀快篩</Link>找方向。</p>
      </section>
      <div className="container service-groups">
        {groups.map(({ id, title, photo, caption, ids }) => (
          <section key={id} aria-labelledby={id} className={photo ? "service-group has-photo" : "service-group"}>
            <div>
              <h2 id={id}>{title}</h2>
              <ul>
                {ids.flatMap((s) => services.find((x) => x.id === s) ?? []).map((s) => (
                  <li key={s.id}>
                    <h3>{s.plainName}</h3>
                    <p>{s.description}</p>
                    <p className="service-facts"><span>{s.duration}</span><span>{s.price}</span></p>
                    <Link className="button button-plain" href={`/booking?service=${s.id}`} aria-label={`預約${s.plainName}`}>預約</Link>
                  </li>
                ))}
              </ul>
            </div>
            {photo && (
              <figure className="photo">
                <ShopPhoto photo={photo} sizes="(max-width:899px) 80vw, 340px" />
                <figcaption>{caption}</figcaption>
              </figure>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
