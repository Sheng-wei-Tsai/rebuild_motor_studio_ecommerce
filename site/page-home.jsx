/* Page sections — Home, Services, Shop, Used, Booking, About, Contact */
const { useState: useState2 } = React;

/* ============== HOME ============== */
const PageHome = ({ go }) => (
  <div>
    {/* HERO */}
    <section data-screen-label="01 Home / Hero" style={{ padding: "24px 20px 28px", borderBottom: "1.5px solid var(--ink)", position: "relative" }}>
      {/* Original logo as featured emblem */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}>
        <LogoOriginal height={92} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap", justifyContent: "center" }}>
        <span className="chip" style={{ background: "var(--red)", color: "var(--cream)", borderColor: "var(--red)" }}>SINCE 2017 · 天母老店</span>
        <span className="chip">SNAP-ON · WÜRTH</span>
      </div>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 64, lineHeight: 0.88, margin: 0, letterSpacing: "0.02em" }}>
        騎得順心，<br/>安心隨行
      </h1>
      <div style={{ fontFamily: "var(--f-display)", fontSize: 22, color: "var(--red)", marginTop: 8, lineHeight: 1.05 }}>
        RIDE EASY.<br/>ARRIVE SAFE.
      </div>
      <p style={{ fontFamily: "var(--f-serif)", fontSize: 14, lineHeight: 1.7, color: "var(--ink-soft)", margin: "14px 0 18px" }}>
        天母在地三十年，從通勤車保養到老偉士整車翻新，<br/>SYM、KYMCO、YAMAHA、HONDA、Vespa、Suzuki 全品牌都修。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button className="btn btn-red" onClick={() => go("booking")} style={{ justifyContent: "center" }}>立即預約 →</button>
        <button className="btn btn-ghost" onClick={() => go("used")} style={{ justifyContent: "center" }}>瀏覽二手車</button>
      </div>
      {/* hero illustration card */}
      <div style={{ marginTop: 16, background: "var(--cream)", border: "1.5px solid var(--ink)", padding: 12, position: "relative" }}>
        <div style={{ position: "absolute", top: 8, left: 12, fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.2em" }}>
          FIG.01 — VESPA PX150E · 1978
        </div>
        <div style={{ position: "absolute", top: 8, right: 12, display: "flex", gap: 8, fontFamily: "var(--f-mono)", fontSize: 9 }}>
          <span className="reg-mark" style={{ width: 12, height: 12 }} />
          <span className="reg-mark" style={{ width: 12, height: 12 }} />
        </div>
        <div style={{ paddingTop: 18 }}>
          <ScooterSVG width={320} />
        </div>
      </div>
    </section>

    {/* MARQUEE */}
    <section data-screen-label="02 Brand Marquee" style={{ background: "var(--ink)", color: "var(--cream)", padding: "12px 0", overflow: "hidden" }}>
      <div className="marquee-track" style={{ fontFamily: "var(--f-display)", fontSize: 20, letterSpacing: "0.04em" }}>
        {[...Array(2)].map((_, i) => (
          <div key={i} style={{ display: "flex", gap: 32, paddingRight: 32 }}>
            {BRANDS.map((b, j) => (
              <span key={j} style={{ display: "flex", alignItems: "center", gap: 32 }}>
                <span style={{ color: "var(--red)" }}>★</span>
                <span>{b.name} · {b.cn}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>

    {/* BRANDS WE SERVICE */}
    <section data-screen-label="03 Brands" style={{ padding: "32px 20px", borderBottom: "1.5px solid var(--ink)" }}>
      <div className="t-mono" style={{ marginBottom: 6 }}>— SECTION 01 / BRANDS WE SERVICE</div>
      <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 36, margin: 0 }}>
        全品牌維修<br/>
        <span style={{ fontFamily: "var(--f-display)", color: "var(--red)", fontSize: 28 }}>EVERY BRAND. EVERY ERA.</span>
      </h2>
      <p style={{ fontFamily: "var(--f-serif)", fontSize: 13, lineHeight: 1.7, color: "var(--ink-soft)", margin: "10px 0 18px" }}>
        American-style customer service — book in advance, transparent pricing, every step explained on LINE.
        <br/>美式服務流程，所有報價透明，過程 LINE 即時更新。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
        {BRANDS.map(b => (
          <div key={b.id} style={{ border: "1.5px solid var(--ink)", padding: 12, background: "var(--cream)", textAlign: "center", minHeight: 100, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 14, color: b.color, letterSpacing: 0 }}>{b.name}</div>
            <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 18, marginTop: 2 }}>{b.cn}</div>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", color: "var(--gray-oil)" }}>EST. {b.est}</div>
          </div>
        ))}
      </div>
    </section>

    {/* SERVICES PREVIEW */}
    <section data-screen-label="04 Services Preview" style={{ padding: "32px 20px", background: "var(--paper-warm)", borderBottom: "1.5px solid var(--ink)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
        <div>
          <div className="t-mono">— SECTION 02 / SERVICES</div>
          <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 36, margin: 0 }}>
            服務 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>SERVICES</span>
          </h2>
        </div>
        <button onClick={() => go("services")} style={{ background: "transparent", border: "none", fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.15em", cursor: "pointer" }}>ALL →</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {SERVICES.slice(0, 4).map((s, i) => (
          <div key={s.id} style={{
            border: "1.5px solid var(--ink)", padding: 12, height: 140,
            background: i === 2 ? "var(--red)" : "var(--cream)",
            color: i === 2 ? "var(--cream)" : "var(--ink)",
            display: "flex", flexDirection: "column", justifyContent: "space-between"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontFamily: "var(--f-display)", fontSize: 22 }}>{s.id}</span>
              <span className="reg-mark" style={{ width: 12, height: 12 }} />
            </div>
            <div>
              <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 18 }}>{s.cn}</div>
              <div style={{ fontFamily: "var(--f-condensed)", fontSize: 10, letterSpacing: "0.15em", marginTop: 2 }}>{s.en}</div>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, marginTop: 6, letterSpacing: "0.1em" }}>{s.price} · {s.time}</div>
            </div>
          </div>
        ))}
      </div>
    </section>

    {/* USED PREVIEW */}
    <section data-screen-label="05 Used Preview" style={{ padding: "32px 20px", borderBottom: "1.5px solid var(--ink)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16 }}>
        <div>
          <div className="t-mono" style={{ color: "var(--red)" }}>— SECTION 03 / FOR SALE</div>
          <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 36, margin: 0 }}>
            二手好車 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)", fontSize: 28 }}>USED BIKES</span>
          </h2>
        </div>
        <button onClick={() => go("used")} style={{ background: "transparent", border: "none", fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.15em", cursor: "pointer" }}>ALL 14 →</button>
      </div>
      <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8 }} className="no-scrollbar">
        {USED_BIKES.slice(0, 4).map(b => (
          <BikeCard key={b.id} bike={b} go={go} compact />
        ))}
      </div>
    </section>

    {/* TESTIMONIALS */}
    <section data-screen-label="06 Testimonials" style={{ padding: "32px 20px", background: "var(--ink)", color: "var(--cream)", borderBottom: "1.5px solid var(--ink)" }}>
      <div className="t-mono" style={{ color: "var(--red)", marginBottom: 6 }}>— SECTION 04 / VOICES</div>
      <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 32, margin: 0 }}>
        客戶心聲<br/>
        <span style={{ fontFamily: "var(--f-display)", color: "var(--brass)", fontSize: 22 }}>WHAT RIDERS SAY</span>
      </h2>
      <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        {TESTIMONIALS.map((t, i) => (
          <div key={i} style={{ border: "1px solid rgba(244,239,230,0.3)", padding: 14, background: "rgba(244,239,230,0.05)" }}>
            <div style={{ fontFamily: "var(--f-serif)", fontSize: 16, lineHeight: 1.5, marginBottom: 10 }}>「{t.quote}」</div>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em" }}>
              <span style={{ color: "var(--brass)" }}>{t.name}</span>
              <span style={{ opacity: 0.6 }}>{t.years}</span>
            </div>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, color: "var(--red)", marginTop: 4, letterSpacing: "0.15em" }}>
              {t.bike}
            </div>
          </div>
        ))}
      </div>
    </section>

    {/* LINE CTA */}
    <section data-screen-label="07 LINE CTA" style={{ padding: "32px 20px", background: "#06C755", color: "#fff", borderBottom: "1.5px solid var(--ink)", textAlign: "center" }}>
      <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.2em", marginBottom: 8 }}>FASTEST WAY TO REACH US</div>
      <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 36, margin: "0 0 8px" }}>
        加入 LINE，立即預約
      </h2>
      <div style={{ fontFamily: "var(--f-display)", fontSize: 18, marginBottom: 12 }}>ADD US ON LINE — BOOK INSTANTLY</div>
      <p style={{ fontFamily: "var(--f-serif)", fontSize: 13, lineHeight: 1.6, opacity: 0.95, marginBottom: 16 }}>
        24h 機器人客服 · 真人 5 分鐘內回覆<br/>
        24h chatbot · real human within 5min
      </p>
      <button className="btn" style={{ background: "#fff", color: "#06C755", border: "1.5px solid #fff", justifyContent: "center", width: "100%" }}>
        加 LINE 好友 · @haofada →
      </button>
      <div style={{
        marginTop: 16, display: "inline-block", padding: 12, background: "#fff",
        border: "1.5px solid #fff"
      }}>
        {/* fake QR */}
        <div style={{
          width: 120, height: 120,
          backgroundImage: `
            repeating-linear-gradient(0deg, var(--ink) 0 4px, transparent 4px 8px),
            repeating-linear-gradient(90deg, var(--ink) 0 4px, transparent 4px 8px)
          `,
          position: "relative"
        }}>
          {[[0,0],[0,90],[90,0]].map(([t,l], i) => (
            <div key={i} style={{ position: "absolute", top: t, left: l, width: 30, height: 30, background: "#fff", border: "5px solid var(--ink)" }}>
              <div style={{ width: "100%", height: "100%", background: "var(--ink)" }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  </div>
);

window.PageHome = PageHome;
