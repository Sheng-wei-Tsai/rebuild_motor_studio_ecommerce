import Link from "next/link";
import { cases } from "@/lib/cases-data";
import { services } from "@/lib/data";
import { HeroParallax } from "@/components/home/HeroParallax";
import { EvidenceGrid } from "@/components/home/EvidenceGrid";
import { GoogleReviewsSection } from "@/components/GoogleReviewsSection";

// Keeps the page static while refreshing the live Google rating every hour.
export const revalidate = 3600;

const offerings = [
  ["maintenance", "日常保養", "M10 6h15v7l7 6v21H6V13h4zM6 22h26M10 13h9v5h-9zM41 22q-10 13 0 14 10-1 0-14z"],
  ["repair", "故障維修", "M27 18A13 13 0 0 1 41 4l-9 9 4 5 9-9a13 13 0 0 1-16 16L12 42a6 6 0 0 1-8-8l17-17zM9 37l2-2"],
  ["emission-test", "排氣定檢", "M4 29V10h34v19zM10 22l6-6 5 5 9-7M21 29v8M10 37h22M38 18h5v22h-8"],
  ["vespa-specialist", "老偉士專修", "M3 31q1-14 15-13l-2 10h8l8-16-4-5h8l5 19M2 31h19M7 32a6 6 0 1 0 12 0M32 33a6 6 0 1 0 12 0 6 6 0 1 0-12 0M30 31q5-10 15-3M6 14h13"],
];

export default function HomePage() {
  return (
    <>
      <HeroParallax />
      <section className="container offerings" id="services">
        <div className="stamp">OUR SERVICES</div>
        <div className="section-title">
          <h2>專業服務</h2>
          <Link href="/services">所有服務　↗</Link>
        </div>
        <div className="service-list">
          {offerings.map(([id, title, path]) => (
            <Link href={"/booking?service=" + id} key={id}>
              <svg width="46" height="46" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={path}/></svg>
              <div><strong>{title}</strong><small>{services.find(s => s.id === id)?.nameEn}</small></div>
              <span>↗</span>
            </Link>
          ))}
        </div>
      </section>
      <EvidenceGrid cases={cases.slice(0,4)} />
      <GoogleReviewsSection />
      <div className="container actions section">
        <Link className="action" href="/new">探索新車 →</Link>
        <Link className="button" href="/used-bikes">二手車與老偉士詢問</Link>
      </div>
    </>
  );
}
