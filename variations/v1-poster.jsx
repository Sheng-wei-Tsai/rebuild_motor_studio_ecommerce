/* =============================================
   VARIATION 1 — POSTER (Editorial Vintage)
   Big chunky type, ticket motifs, magazine layout
   ============================================= */

const V1Desktop = () => (
  <div className="paper-grain" style={{
    width: 1280, height: 1700, background: "var(--paper)",
    color: "var(--ink)", overflow: "hidden", position: "relative"
  }}>
    {/* TOP BAR */}
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "12px 32px", borderBottom: "1.5px solid var(--ink)",
      fontFamily: "var(--f-mono)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.15em"
    }}>
      <span>NO. 099 · TIANMU · EST. 2017</span>
      <span>09:30 — 20:00 · MON–FRI</span>
      <span>(02) 2873–5552</span>
    </div>

    {/* NAV */}
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "20px 32px", borderBottom: "1.5px solid var(--ink)"
    }}>
      <LogoWordmark height={42} />
      <nav style={{ display: "flex", gap: 32, fontFamily: "var(--f-condensed)", fontSize: 14, textTransform: "uppercase", letterSpacing: "0.15em", fontWeight: 700 }}>
        <span>服務 / Services</span>
        <span>商店 / Shop</span>
        <span>二手車 / Used</span>
        <span>預約 / Booking</span>
        <span>關於 / About</span>
      </nav>
      <button className="btn btn-red" style={{ padding: "10px 18px", fontSize: 13 }}>
        立即預約 →
      </button>
    </div>

    {/* HERO */}
    <div style={{ padding: "48px 32px 32px", borderBottom: "1.5px solid var(--ink)", position: "relative" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 24 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <span className="chip" style={{ background: "var(--red)", color: "var(--cream)", borderColor: "var(--red)" }}>SINCE 1985 · 老偉士專修</span>
            <span style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.15em" }}>VOL.099 / SPRING 2026</span>
          </div>
          <h1 style={{
            fontFamily: "var(--f-serif)", fontWeight: 900,
            fontSize: 168, lineHeight: 0.85, margin: "0 0 8px",
            letterSpacing: "0.02em"
          }}>
            騎得順<br/>心，安心<br/>隨行。
          </h1>
          <div style={{
            fontFamily: "var(--f-display)", fontSize: 48, lineHeight: 1,
            color: "var(--red)", marginTop: 12, letterSpacing: "-0.01em"
          }}>
            RIDE EASY. ARRIVE SAFE.
          </div>
        </div>

        {/* Right column: chop + image stack */}
        <div style={{ width: 380, display: "flex", flexDirection: "column", gap: 16 }}>
          <LogoChop size={120} />
          <div style={{
            background: "var(--ink)", color: "var(--cream)", padding: 20,
            border: "1.5px solid var(--ink)"
          }}>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em", marginBottom: 8, opacity: 0.7 }}>
              ESTABLISHED · 天母東路八巷九十九號
            </div>
            <div style={{ fontFamily: "var(--f-serif)", fontSize: 22, lineHeight: 1.4 }}>
              「把每一台車當成自己的」<br/>
              <span style={{ fontFamily: "var(--f-condensed)", fontSize: 13, letterSpacing: "0.1em", color: "var(--brass)" }}>
                — TREATING EVERY BIKE AS OUR OWN
              </span>
            </div>
          </div>
          {/* Vespa silhouette */}
          <div style={{ background: "var(--cream)", border: "1.5px solid var(--ink)", padding: 16, position: "relative" }}>
            <div style={{ position: "absolute", top: 8, right: 12, fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.2em" }}>
              FIG.01 — VESPA PX150
            </div>
            <VespaSilhouette width={340} />
          </div>
        </div>
      </div>
    </div>

    {/* MARQUEE */}
    <div style={{
      background: "var(--ink)", color: "var(--cream)", padding: "14px 0",
      borderBottom: "1.5px solid var(--ink)", overflow: "hidden"
    }}>
      <div className="marquee-track" style={{ fontFamily: "var(--f-display)", fontSize: 26, letterSpacing: "0.05em" }}>
        {[...Array(2)].map((_, i) => (
          <div key={i} style={{ display: "flex", gap: 40, paddingRight: 40 }}>
            {["維修保養 · MAINTENANCE", "排氣定檢 · EMISSION", "二手買賣 · USED BIKES", "道路救援 · ROADSIDE", "強制險代辦 · INSURANCE", "機車托運 · TRANSPORT"].map((t, j) => (
              <span key={j} style={{ display: "flex", alignItems: "center", gap: 40 }}>
                <span style={{ color: "var(--red)" }}>★</span> {t}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>

    {/* SERVICE GRID */}
    <div style={{ padding: "48px 32px", borderBottom: "1.5px solid var(--ink)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 32 }}>
        <div>
          <div className="t-mono" style={{ marginBottom: 4 }}>— SECTION 01 / SERVICES</div>
          <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 64, margin: 0, letterSpacing: "0.02em" }}>
            服務項目 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>SERVICES</span>
          </h2>
        </div>
        <div style={{ width: 320, fontFamily: "var(--f-serif)", fontSize: 14, lineHeight: 1.6, color: "var(--ink-soft)" }}>
          從日常通勤到老偉士整車翻新，每一個流程都用心把關。
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
        {[
          { num: "01", cn: "全車保養", en: "FULL SERVICE", price: "NT$ 800+" },
          { num: "02", cn: "排氣定檢", en: "EMISSION", price: "NT$ 250" },
          { num: "03", cn: "老偉士翻修", en: "VESPA RESTO", price: "估價" },
          { num: "04", cn: "強制險代辦", en: "INSURANCE", price: "代辦" },
        ].map((s, i) => (
          <div key={i} style={{
            border: "1.5px solid var(--ink)",
            padding: 20, background: i === 2 ? "var(--red)" : "var(--cream)",
            color: i === 2 ? "var(--cream)" : "var(--ink)",
            display: "flex", flexDirection: "column", gap: 12, height: 200
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: "var(--f-display)", fontSize: 32 }}>{s.num}</span>
              <div className="reg-mark" />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 28 }}>{s.cn}</div>
              <div style={{ fontFamily: "var(--f-condensed)", fontSize: 12, letterSpacing: "0.2em", marginTop: 4 }}>{s.en}</div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em" }}>
              <span>{s.price}</span>
              <span>→</span>
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* USED BIKES STRIP */}
    <div style={{ padding: "40px 32px", background: "var(--paper-warm)", borderBottom: "1.5px solid var(--ink)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 24 }}>
        <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 48, margin: 0 }}>
          二手拍賣 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)", fontSize: 36 }}>USED BIKES</span>
        </h2>
        <span className="t-mono">VIEW ALL 24 LISTINGS →</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
        {[
          { name: "VESPA PX150", year: "1978", price: "168,000", color: "var(--red)" },
          { name: "SYM 野狼 125", year: "1982", price: "42,000", color: "var(--ink)" },
          { name: "YAMAHA RX-100", year: "1985", price: "78,000", color: "var(--olive)" },
        ].map((b, i) => (
          <div key={i} style={{ background: "var(--cream)", border: "1.5px solid var(--ink)", padding: 16 }}>
            <div style={{ background: b.color, height: 140, marginBottom: 12, position: "relative", overflow: "hidden" }}>
              <div style={{ position: "absolute", top: 8, left: 8, color: "var(--cream)", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em" }}>
                LOT #{String(i + 1).padStart(3, "0")}
              </div>
              <div style={{ position: "absolute", bottom: 12, right: 12 }}>
                <VespaSilhouette width={140} color="var(--cream)" />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <div>
                <div style={{ fontFamily: "var(--f-condensed)", fontWeight: 700, fontSize: 18, letterSpacing: "0.04em" }}>{b.name}</div>
                <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)" }}>YR. {b.year}</div>
              </div>
              <div style={{ fontFamily: "var(--f-display)", fontSize: 22, color: "var(--red)" }}>${b.price}</div>
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* FOOTER STAMP */}
    <div style={{ padding: "32px", display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "3px double var(--ink)" }}>
      <div className="t-mono">© 2026 HAOFADA MOTOR STUDIO · 好發達車業</div>
      <LogoChop size={64} />
      <div className="t-mono">台北市士林區天母東路8巷99號</div>
    </div>
  </div>
);

window.V1Desktop = V1Desktop;
