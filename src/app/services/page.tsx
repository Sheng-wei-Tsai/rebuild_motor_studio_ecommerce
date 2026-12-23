import type { Metadata } from "next";
import Link from "next/link";
import { services } from "@/lib/data";

export const metadata: Metadata = {
  title: "服務項目",
  description: "好發達車業提供機車保養、維修、排氣定檢、道路救援、二手車買賣與老偉士專修。",
};

export default function ServicesPage() {
  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Services · 服務項目</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>我們的服務</h1>
          <p className="lead">從日常通勤車保養到老車整車翻修，全品牌均可服務。</p>
          <p>不確定該做哪一項？先看<Link href="/guide" style={{ fontWeight: 700 }}>天母騎士的保養指南</Link>，或用<Link href="/check" style={{ fontWeight: 700 }}>車款規格與症狀快篩</Link>找方向。</p>
        </div>
      </section>
      <section className="section">
        <div className="container grid">
          {services.map((service) => (
            <article className="card service-detail" key={service.id} style={{ alignItems: "center", display: "grid", gap: "1rem", gridTemplateColumns: "80px 1fr auto", padding: "1rem" }}>
              <div className="display-en" style={{ fontSize: "2.8rem" }}>{service.number}</div>
              <div>
                <h2 style={{ fontFamily: "var(--f-serif)", margin: 0 }}>{service.nameCn}</h2>
                <div className="eyebrow" style={{ color: "var(--gray-oil)" }}>{service.nameEn}</div>
                <p>{service.description}</p>
                <span className="chip">{service.duration}</span>{" "}
                <span className="chip">{service.brandCoverage}</span>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="price" style={{ color: "var(--ink)" }}>{service.price}</div>
                <Link className="button button-red" href={`/booking?service=${service.id}`}>預約</Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
