import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { GoogleReviewsSection } from "@/components/GoogleReviewsSection";
import { shopInfo } from "@/lib/data";

// Keeps the page static while refreshing the live Google rating every hour.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "聯絡我們",
  description: "好發達車業地址、電話、營業時間與聯絡表單。",
};

export default function ContactPage() {
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${shopInfo.latitude},${shopInfo.longitude}`;

  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Contact · 聯絡我們</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>找我們</h1>
          <p className="lead">{shopInfo.addressCn}</p>
        </div>
      </section>
      <section className="section">
        <div className="container hero-grid">
          <div className="grid">
            <div className="card" style={{ padding: "1rem" }}>
              <div className="eyebrow">Address</div>
              <h2 style={{ fontFamily: "var(--f-serif)" }}>{shopInfo.addressCn}</h2>
              <p>{shopInfo.addressEn}</p>
              <a className="button button-ghost" href={mapUrl} target="_blank" rel="noreferrer">開啟 Google Maps</a>
            </div>
            <div className="card" style={{ padding: "1rem" }}>
              <div className="eyebrow">Hours</div>
              <p>
                週一至週五 <strong>{shopInfo.hoursWeekday}</strong>
                <br />
                週六 <strong>{shopInfo.hoursSaturday}</strong>
                <br />
                週日 <strong style={{ color: "var(--red)" }}>{shopInfo.hoursSunday}</strong>
              </p>
              <a className="button" href={shopInfo.telHref}>{shopInfo.phone}</a>
            </div>
          </div>
          <ContactForm />
        </div>
        <div className="container" style={{ marginTop: "2rem" }}>
          <GoogleReviewsSection variant="card" />
        </div>
      </section>
    </>
  );
}
