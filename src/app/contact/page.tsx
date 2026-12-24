import type { Metadata } from "next";
import { ShopPhoto } from "@/components/Photos";
import { GoogleReviewsSection } from "@/components/GoogleReviewsSection";
import { HoursTable } from "@/components/HoursTable";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";
import { directionsUrl } from "@/lib/hours";
import { shopPhotos } from "@/lib/photos";
import "./contact.css";

// Keeps the page static while refreshing the live Google rating every hour.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "聯絡我們",
  description: "好發達車業地址、電話、營業時間與到店路線。",
};

export default function ContactPage() {
  return (
    <>
      <div className="container contact">
        <section className="contact-where" aria-labelledby="where">
          <h1 id="where"><span className="title">天母東路8巷<wbr />99號</span></h1>
          <p>{shopInfo.addressCn}</p>
          <p lang="en">{shopInfo.nameEn.replace(/\w+/g, (w) => w[0] + w.slice(1).toLowerCase())}, {shopInfo.addressEn}</p>
          <div className="button-row">
            <a className="button" href={directionsUrl} target="_blank" rel="noopener noreferrer">開 Google 地圖導航</a>
          </div>
        </section>
        <section className="contact-when" aria-labelledby="when">
          <h2 id="when">營業時間</h2>
          <HoursTable />
          <h2>電話</h2>
          <TrackedLink className="contact-phone" event="booking_click" href={shopInfo.telHref}>{shopInfo.phone}</TrackedLink>
          <p className="note">先想好車型、年份、想做的服務或遇到的狀況，電話裡會快很多。車子發不動也請直接打。</p>
        </section>
        <div className="contact-photos">
          <figure className="photo">
            <ShopPhoto photo={shopPhotos.bench} sizes="(max-width:899px) 55vw, 420px" loading="eager" />
            <figcaption>店裡牆上的六角招牌。</figcaption>
          </figure>
          <figure className="photo">
            <ShopPhoto photo={shopPhotos.plaque} sizes="(max-width:899px) 45vw, 340px" loading="eager" />
            <figcaption>排氣檢驗站的牌子。</figcaption>
          </figure>
        </div>
      </div>
      <GoogleReviewsSection variant="card" />
    </>
  );
}
