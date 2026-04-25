/* =============================================
   VARIATION 3 — TICKET (Postcard / Travel Stub)
   Soft cream, ticket-stub motifs, postcard imagery, warm
   ============================================= */

const V3Desktop = () => (
  <div className="paper-grain" style={{
    width: 1280, height: 1700, background: "var(--cream)",
    color: "var(--ink)", overflow: "hidden", position: "relative"
  }}>
    {/* TOP — postage stamp row */}
    <div style={{
      padding: "16px 32px", display: "flex", justifyContent: "space-between", alignItems: "center",
      borderBottom: "1.5px solid var(--ink)"
    }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <div style={{
          width: 42, height: 50, background: "var(--red)",
          backgroundImage: "radial-gradient(circle at 0 50%, var(--cream) 4px, transparent 4px), radial-gradient(circle at 100% 50%, var(--cream) 4px, transparent 4px)",
          color: "var(--cream)", fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 24,
          display: "flex", alignItems: "center", justifyContent: "center"
        }}>好</div>
        <div>
          <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 22, letterSpacing: "0.04em" }}>好發達車業</div>
          <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.25em" }}>HAOFADA · MOTOR · STUDIO</div>
        </div>
      </div>
      <nav style={{ display: "flex", gap: 24, fontFamily: "var(--f-condensed)", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.18em", fontWeight: 600 }}>
        <span>服務</span><span>商店</span><span>二手車</span><span>預約</span><span>聯絡</span>
      </nav>
      <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.2em" }}>
        ☎ 02 · 2873 · 5552
      </div>
    </div>

    {/* HERO — postcard layout */}
    <div style={{ padding: "32px", borderBottom: "2px dashed var(--ink)", position: "relative" }}>
      <div style={{
        background: "var(--cream)",
        border: "1.5px solid var(--ink)",
        position: "relative",
        boxShadow: "12px 12px 0 var(--red)"
      }}>
        {/* Card layout: image left, text right */}
        <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", minHeight: 540 }}>
          {/* LEFT — illustrated landscape */}
          <div style={{
            background: "linear-gradient(180deg, #E8C97A 0%, #DBA84F 50%, #C8261D 100%)",
            position: "relative", overflow: "hidden",
            borderRight: "1.5px solid var(--ink)"
          }}>
            {/* sun */}
            <div style={{
              position: "absolute", top: 60, right: 80,
              width: 110, height: 110, borderRadius: "50%",
              background: "var(--cream)",
              boxShadow: "0 0 0 8px rgba(244,239,230,0.3), 0 0 0 18px rgba(244,239,230,0.15)"
            }} />
            {/* mountains */}
            <svg viewBox="0 0 600 540" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
              <polygon points="0,400 150,200 280,330 380,180 540,360 600,300 600,540 0,540" fill="var(--olive)" opacity="0.85" />
              <polygon points="0,440 100,320 220,400 360,300 480,420 600,380 600,540 0,540" fill="var(--ink)" opacity="0.7" />
              {/* road */}
              <polygon points="0,540 600,540 380,420 240,420" fill="var(--ink)" />
              <line x1="200" y1="540" x2="300" y2="430" stroke="var(--cream)" strokeWidth="3" strokeDasharray="8 8" />
            </svg>
            {/* vespa on road */}
            <div style={{ position: "absolute", bottom: 80, left: "50%", transform: "translateX(-50%)" }}>
              <VespaSilhouette width={260} color="var(--ink)" />
            </div>
            {/* postcard greeting */}
            <div style={{
              position: "absolute", top: 24, left: 24,
              fontFamily: "var(--f-stencil)", fontSize: 28, color: "var(--cream)",
              letterSpacing: "0.05em", lineHeight: 1
            }}>
              GREETINGS<br/>FROM TIANMU
            </div>
            <div style={{
              position: "absolute", bottom: 24, right: 24,
              fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em",
              color: "var(--cream)", textAlign: "right"
            }}>
              POSTCARD · NO. 099<br/>
              TAIPEI · TAIWAN
            </div>
          </div>

          {/* RIGHT — text card */}
          <div style={{ padding: "40px 36px", display: "flex", flexDirection: "column", gap: 18, position: "relative" }}>
            {/* perforation line */}
            <div style={{
              position: "absolute", left: 0, top: 24, bottom: 24, width: 1,
              borderLeft: "1.5px dashed var(--ink)"
            }} />
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="t-mono" style={{ color: "var(--red)" }}>EST. 2017 · TIANMU</span>
              <span className="t-mono">VOL. 099</span>
            </div>
            <h1 style={{
              fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 88,
              lineHeight: 0.9, margin: 0, letterSpacing: "0.02em"
            }}>
              騎得<br/>順心，<br/>
              <span style={{ color: "var(--red)" }}>安心</span>隨行
            </h1>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 22, color: "var(--ink)", letterSpacing: "-0.01em", lineHeight: 1.05 }}>
              RIDE EASY.<br/>ARRIVE SAFE.
            </div>
            <p style={{ fontFamily: "var(--f-serif)", fontSize: 14, lineHeight: 1.7, margin: "8px 0 0", color: "var(--ink-soft)" }}>
              在天母街角的小店，一群愛車人陪著你的愛車走過每一段路。從通勤車保養到老偉士的整車翻新，每一個細節都用心對待。
            </p>
            <div style={{ display: "flex", gap: 10, marginTop: "auto", paddingTop: 16 }}>
              <button className="btn btn-red">立即預約 →</button>
              <button className="btn btn-ghost">瀏覽二手車</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    {/* SERVICES — receipt/stubs */}
    <div style={{ padding: "48px 32px 32px", background: "var(--paper-warm)", borderBottom: "1.5px solid var(--ink)" }}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 8 }}>★ ★ ★  WHAT WE DO  ★ ★ ★</div>
        <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 64, margin: 0 }}>
          服務 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>SERVICES</span>
        </h2>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 20 }}>
        {[
          { num: "01", cn: "全車保養", en: "FULL MAINTENANCE", desc: "完整檢測，從機油到煞車", price: "FROM NT$ 800" },
          { num: "02", cn: "排氣定檢", en: "EMISSION TEST", desc: "政府認證定檢站", price: "NT$ 250" },
          { num: "03", cn: "老偉士翻修", en: "VESPA RESTORATION", desc: "整車翻新，30+ 工作天", price: "QUOTE ON REQ." },
          { num: "04", cn: "二手買賣", en: "USED BIKE TRADE", desc: "誠信收購、嚴選二手", price: "EVALUATED" },
        ].map((s, i) => (
          <div key={i} style={{
            background: "var(--cream)",
            border: "1.5px solid var(--ink)",
            padding: "20px 24px",
            display: "grid", gridTemplateColumns: "60px 1fr auto", gap: 20,
            alignItems: "center",
            position: "relative",
            backgroundImage: "radial-gradient(circle at 0 50%, var(--paper-warm) 8px, transparent 8px), radial-gradient(circle at 100% 50%, var(--paper-warm) 8px, transparent 8px)",
            backgroundRepeat: "no-repeat",
            backgroundPosition: "left center, right center",
          }}>
            <div style={{
              fontFamily: "var(--f-display)", fontSize: 48, color: "var(--red)", lineHeight: 1
            }}>{s.num}</div>
            <div>
              <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 22 }}>{s.cn}</div>
              <div style={{ fontFamily: "var(--f-condensed)", fontSize: 12, letterSpacing: "0.2em", color: "var(--gray-oil)", marginTop: 2 }}>{s.en}</div>
              <div style={{ fontFamily: "var(--f-serif)", fontSize: 13, marginTop: 6, color: "var(--ink-soft)" }}>{s.desc}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="chip" style={{ background: "var(--ink)", color: "var(--cream)", borderColor: "var(--ink)" }}>{s.price}</div>
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* USED BIKES — vintage ad style */}
    <div style={{ padding: "32px", borderBottom: "1.5px solid var(--ink)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 24 }}>
        <div>
          <div className="t-mono" style={{ color: "var(--red)" }}>SECTION 03 / FOR SALE</div>
          <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 56, margin: 0 }}>
            二手好車 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)", fontSize: 40 }}>FOR SALE</span>
          </h2>
        </div>
        <span style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.2em" }}>VIEW ALL →</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
        {[
          { name: "VESPA PX150E", year: "1978", price: "168,000", color: "#C8261D" },
          { name: "SYM 野狼 125", year: "1982", price: "42,000", color: "#5C5A3E" },
          { name: "YAMAHA RX-100", year: "1985", price: "78,000", color: "#B8915C" },
        ].map((b, i) => (
          <div key={i} style={{
            background: "var(--cream)", border: "1.5px solid var(--ink)",
            padding: 0, position: "relative",
            transform: i === 1 ? "rotate(-1deg)" : (i === 2 ? "rotate(0.8deg)" : "rotate(-0.4deg)")
          }}>
            <div style={{ background: b.color, padding: "16px 14px", borderBottom: "1.5px solid var(--ink)", color: "var(--cream)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em" }}>NO. {String(i+1).padStart(3,"0")}</span>
              <span style={{ fontFamily: "var(--f-stencil)", fontSize: 14, letterSpacing: "0.1em" }}>FOR SALE</span>
            </div>
            <div style={{ padding: "20px 16px", background: "var(--paper)" }}>
              <VespaSilhouette width={220} color="var(--ink)" />
            </div>
            <div style={{ padding: "16px", borderTop: "1.5px solid var(--ink)" }}>
              <div style={{ fontFamily: "var(--f-condensed)", fontWeight: 700, fontSize: 20, letterSpacing: "0.04em" }}>{b.name}</div>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.15em", color: "var(--gray-oil)", marginTop: 2 }}>YEAR · {b.year}</div>
              <div style={{ fontFamily: "var(--f-display)", fontSize: 28, color: "var(--red)", marginTop: 8 }}>NT$ {b.price}</div>
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* FOOTER */}
    <div style={{ padding: "24px 32px", display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--ink)", color: "var(--cream)" }}>
      <div className="t-mono" style={{ opacity: 0.6 }}>© 2026 HAOFADA MOTOR STUDIO</div>
      <div style={{ display: "flex", gap: 16, fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em" }}>
        <span>INSTAGRAM</span><span>LINE</span><span>FACEBOOK</span>
      </div>
      <div className="t-mono">天母東路8巷99號</div>
    </div>
  </div>
);

window.V3Desktop = V3Desktop;
