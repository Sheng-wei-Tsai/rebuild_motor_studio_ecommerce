import Link from "next/link";
import { BikeArt } from "@/components/BikeArt";
import { BikeCard } from "@/components/BikeCard";
import { brands, services, testimonials, usedBikes } from "@/lib/data";
import { cases } from "@/lib/cases-data";

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <div className="eyebrow">Since 2017 · Tianmu Motor Studio</div>
            <h1 className="display">
              騎得順心，
              <br />
              安心隨行
            </h1>
            <div className="display-en" style={{ fontSize: "clamp(1.8rem, 4vw, 3rem)", marginTop: "0.75rem" }}>
              Ride easy. Arrive safe.
            </div>
            <p>
              天母在地機車維修、保養、排氣定檢與老偉士專修。SYM、KYMCO、YAMAHA、HONDA、VESPA、SUZUKI 全品牌服務。
            </p>
            <div className="hero-actions">
              <Link className="button button-red" href="/booking">立即預約</Link>
              <Link className="button button-ghost" href="/used-bikes">瀏覽二手車</Link>
              <Link className="button button-line" href="/contact">聯絡店家</Link>
            </div>
          </div>
          <div className="hero-panel">
            <div className="hero-panel-top">
              <span>FIG.01 · VESPA PX150E · 1978</span>
              <span>SNAP-ON · WÜRTH</span>
            </div>
            <BikeArt brand="VESPA" />
          </div>
        </div>
      </section>

      <section className="brand-marquee" aria-label="Brands serviced">
        <div className="marquee-track">
          {[...brands, ...brands].map((brand, index) => (
            <span key={`${brand.id}-${index}`}>★ {brand.name} · {brand.nameCn}</span>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="eyebrow">Brands We Service</div>
          <h2 className="display" style={{ fontSize: "clamp(2.2rem, 4vw, 3.8rem)", margin: "0 0 1rem" }}>
            全品牌維修
          </h2>
          <div className="grid grid-3">
            {brands.map((brand) => (
              <article className="card" key={brand.id} style={{ padding: "1rem", textAlign: "center" }}>
                <div className="display-en" style={{ color: brand.color, fontSize: "1.3rem" }}>{brand.name}</div>
                <h3 style={{ fontFamily: "var(--f-serif)", fontSize: "1.4rem", margin: "0.25rem 0" }}>{brand.nameCn}</h3>
                <span className="eyebrow" style={{ color: "var(--gray-oil)" }}>Est. {brand.established}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "var(--paper-warm)" }}>
        <div className="container">
          <div style={{ alignItems: "end", display: "flex", justifyContent: "space-between", gap: "1rem", marginBottom: "1rem" }}>
            <div>
              <div className="eyebrow">Services</div>
              <h2 className="display" style={{ fontSize: "clamp(2rem, 4vw, 3.5rem)", margin: 0 }}>服務項目</h2>
            </div>
            <Link href="/services">All services</Link>
          </div>
          <div className="grid grid-4">
            {services.slice(0, 4).map((service) => (
              <article className="card" key={service.id} style={{ padding: "1rem" }}>
                <div className="display-en">{service.number}</div>
                <h3 style={{ fontFamily: "var(--f-serif)", marginBottom: "0.25rem" }}>{service.nameCn}</h3>
                <p style={{ color: "var(--ink-soft)", minHeight: 72 }}>{service.description}</p>
                <span className="chip">{service.price} · {service.duration}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "var(--paper-warm)" }}>
        <div className="container">
          <div style={{ alignItems: "end", display: "flex", justifyContent: "space-between", gap: "1rem", marginBottom: "1rem" }}>
            <div>
              <div className="eyebrow">Recent Work</div>
              <h2 className="display" style={{ fontSize: "clamp(2rem, 4vw, 3.5rem)", margin: 0 }}>案例精選</h2>
            </div>
            <Link href="/cases">All cases</Link>
          </div>
          <div className="grid grid-3">
            {cases.slice(0, 3).map((c) => (
              <Link key={c.id} href="/cases" style={{ textDecoration: "none" }}>
                <article className="card" style={{ overflow: "hidden" }}>
                  <div
                    style={{
                      aspectRatio: "4/3",
                      background: c.accent + "18",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "var(--f-display)",
                        fontSize: "clamp(3rem, 6vw, 5rem)",
                        color: c.accent,
                        opacity: 0.2,
                        userSelect: "none",
                      }}
                    >
                      {c.title[0]}
                    </span>
                  </div>
                  <div style={{ padding: "0.85rem" }}>
                    <div className="eyebrow" style={{ color: "var(--gray-oil)", marginBottom: "0.25rem" }}>{c.date}</div>
                    <h3 style={{ fontFamily: "var(--f-serif)", fontSize: "1rem", margin: "0 0 0.4rem" }}>{c.title}</h3>
                    <p style={{ color: "var(--ink-soft)", fontSize: "0.85rem", margin: 0, lineHeight: 1.55 }}>{c.excerpt}</p>
                  </div>
                </article>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div style={{ alignItems: "end", display: "flex", justifyContent: "space-between", gap: "1rem", marginBottom: "1rem" }}>
            <div>
              <div className="eyebrow">For Sale</div>
              <h2 className="display" style={{ fontSize: "clamp(2rem, 4vw, 3.5rem)", margin: 0 }}>二手好車</h2>
            </div>
            <Link href="/used-bikes">All {usedBikes.length}</Link>
          </div>
          <div className="grid grid-3">
            {usedBikes.slice(0, 3).map((bike) => <BikeCard key={bike.id} bike={bike} />)}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "var(--ink)", color: "var(--cream)" }}>
        <div className="container">
          <div className="eyebrow" style={{ color: "var(--brass)" }}>Rider Voices</div>
          <h2 className="display" style={{ fontSize: "clamp(2rem, 4vw, 3.2rem)", margin: "0 0 1rem" }}>客戶心聲</h2>
          <div className="grid grid-3">
            {testimonials.map((testimonial) => (
              <article key={testimonial.name} className="card" style={{ background: "rgba(244,239,230,0.08)", color: "var(--cream)", padding: "1rem" }}>
                <p style={{ fontFamily: "var(--f-serif)", lineHeight: 1.8 }}>「{testimonial.quote}」</p>
                <strong style={{ color: "var(--brass)" }}>{testimonial.name}</strong>
                <div className="eyebrow">{testimonial.bike}</div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
