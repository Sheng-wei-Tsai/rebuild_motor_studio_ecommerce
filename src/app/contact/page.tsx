import { Neighbourhood } from "@/components/Neighbourhood";
import { paired } from "@/lib/languages";
import { Feedback } from "@/components/ServiceRail";
import type { Metadata } from "next";
import { ShopPhoto } from "@/components/Photos";
import { GoogleReviewsSection } from "@/components/GoogleReviewsSection";
import { LetteredHeading } from "@/components/Lettering";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";
import { directionsUrl, HOURS } from "@/lib/hours";
import { shopPhotos } from "@/lib/photos";
import "./contact.css";

// Keeps the page static while refreshing the live Google rating every hour.
export const revalidate = 3600;

export const metadata: Metadata = {
  alternates: paired("/contact"),
  title: "聯絡我們",
  description: "天母好發達車業的地址、電話、營業時間與到店路線。從芝山、陽明山來店驗排氣或檢查煞車，提供英文操作的中文報修小卡。",
};

export default function ContactPage() {
  return (
    <>
      <section className="wall contact-where">
        <div className="container">
          <LetteredHeading id="contact" text="天母東路8巷99號" />
          <div>
            <p className="contact-address">{shopInfo.addressCn}</p>
            <p lang="en">{shopInfo.nameEn.replace(/\w+/g, (w) => w[0] + w.slice(1).toLowerCase())}, {shopInfo.addressEn}</p>
            <a className="button" href={directionsUrl} target="_blank" rel="noopener noreferrer">開 Google 地圖導航</a>
          </div>
        </div>
      </section>
      <section className="steel contact-when" aria-labelledby="when">
        <div className="container">
          <div>
            <h2 id="when">營業時間</h2>
            <table aria-label="營業時間">
              <tbody>{HOURS.map(([day, time]) => <tr key={day}><th scope="row">{day}</th><td>{time}</td></tr>)}</tbody>
            </table>
          </div>
          <div>
            <h2>電話</h2>
            <TrackedLink className="contact-phone" event="booking_click" href={shopInfo.telHref}>{shopInfo.phone}</TrackedLink>
            <p>車子發不動，也請直接來電。</p>
          </div>
        </div>
      </section>
      <section className="lacquer contact-photo">
        <div className="container">
          <ShopPhoto photo={shopPhotos.lift} sizes="(max-width:899px) 100vw, 750px" />
          <div>
            <h2 className="title">來電前先準備</h2>
            <ul>
              <li><b>車型和年份</b>行照上的廠牌、型式和出廠年月。</li>
              <li><b>想做的服務</b>保養、修車、驗排氣，或是老車整修。</li>
              <li><b>遇到的狀況</b>什麼時候開始、冷車還是熱車、有沒有異音。</li>
            </ul>
          </div>
        </div>
      </section>
      <Neighbourhood />
      <Feedback />
      <GoogleReviewsSection variant="card" />
    </>
  );
}
