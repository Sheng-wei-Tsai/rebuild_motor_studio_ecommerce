/* =============================================
   VARIATION 2 — GARAGE (Workshop / Industrial)
   Bold mechanical, technical drawings, monospace data
   ============================================= */

const V2Desktop = () => (
  <div style={{
    width: 1280, height: 1700, background: "var(--ink)",
    color: "var(--cream)", overflow: "hidden", position: "relative",
    fontFamily: "var(--f-sans)"
  }}>
    {/* Grid lines bg */}
    <div style={{
      position: "absolute", inset: 0,
      backgroundImage: "linear-gradient(rgba(244,239,230,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(244,239,230,0.04) 1px, transparent 1px)",
      backgroundSize: "40px 40px",
      pointerEvents: "none"
    }} />

    {/* TOP TICKER */}
    <div style={{
      borderBottom: "1px solid rgba(244,239,230,0.2)",
      padding: "10px 32px", display: "flex", justifyContent: "space-between",
      fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.15em", textTransform: "uppercase",
      position: "relative", zIndex: 1
    }}>
      <span style={{ color: "var(--red)" }}>● OPEN NOW</span>
      <span>WORKSHOP STATUS / 7 BAYS · 3 LIFTS · 2 TECHNICIANS</span>
      <span>25.117°N 121.532°E</span>
    </div>

    {/* NAV */}
    <div style={{
      padding: "24px 32px", display: "flex", justifyContent: "space-between", alignItems: "center",
      borderBottom: "1px solid rgba(244,239,230,0.2)", position: "relative", zIndex: 1
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <LogoBadge size={64} color="var(--cream)" bg="transparent" />
        <div>
          <div style={{ fontFamily: "var(--f-display)", fontSize: 28, letterSpacing: "0.02em" }}>HAOFADA</div>
          <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.25em", opacity: 0.6 }}>MOTOR · STUDIO · TPE</div>
        </div>
      </div>
      <nav style={{ display: "flex", gap: 28, fontFamily: "var(--f-mono)", fontSize: 12, textTransform: "uppercase", letterSpacing: "0.2em" }}>
        {["WORK", "SHOP", "USED", "BOOK", "INFO"].map((n, i) => (
          <span key={i}>0{i+1} · {n}</span>
        ))}
      </nav>
      <button className="btn btn-red" style={{ padding: "10px 18px", fontSize: 12 }}>BOOK SERVICE →</button>
    </div>

    {/* HERO — Spec sheet style */}
    <div style={{ padding: "48px 32px", display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 32, position: "relative", zIndex: 1, borderBottom: "1px solid rgba(244,239,230,0.2)" }}>
      {/* Left: data */}
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.2em", color: "var(--red)" }}>
          [ FILE — 001 / EST. 2017 ]
        </div>
        <h1 style={{
          fontFamily: "var(--f-serif)", fontWeight: 900,
          fontSize: 96, lineHeight: 0.9, margin: 0, letterSpacing: "0.02em"
        }}>
          老偉士的<br/>
          <span style={{ color: "var(--red)" }}>第二人生</span>
        </h1>
        <div style={{ fontFamily: "var(--f-display)", fontSize: 32, color: "var(--brass)", letterSpacing: "-0.01em", lineHeight: 1 }}>
          A SECOND LIFE FOR<br/>VINTAGE SCOOTERS
        </div>
        <p style={{ fontFamily: "var(--f-serif)", fontSize: 16, lineHeight: 1.6, opacity: 0.85, maxWidth: 380 }}>
          天母在地三十年，從通勤車到 Vespa、SYM 野狼、YAMAHA 二行程，每一台都當作自己的車來修。
        </p>

        <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
          <button className="btn btn-red">預約進廠 BOOK NOW</button>
          <button className="btn btn-ghost" style={{ color: "var(--cream)", borderColor: "var(--cream)" }}>瀏覽二手車</button>
        </div>

        {/* spec block */}
        <div style={{ borderTop: "1px solid rgba(244,239,230,0.3)", paddingTop: 16, marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em" }}>
          <div>
            <div style={{ color: "var(--red)" }}>YEARS</div>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 28, color: "var(--cream)" }}>30+</div>
          </div>
          <div>
            <div style={{ color: "var(--red)" }}>BIKES SERVED</div>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 28, color: "var(--cream)" }}>12K</div>
          </div>
          <div>
            <div style={{ color: "var(--red)" }}>RESTORED</div>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 28, color: "var(--cream)" }}>340</div>
          </div>
        </div>
      </div>

      {/* Right: technical drawing */}
      <div style={{
        background: "var(--cream)", color: "var(--ink)", padding: 24,
        position: "relative", border: "1px solid var(--cream)"
      }}>
        {/* corner marks */}
        {[[8,8],[null,8,8],[8,null,8],[null,8,null,8]].map((c, i) => {
          const [t, r, b, l] = [c[0], c[1], c[2], c[3]];
          return (
            <div key={i} style={{
              position: "absolute",
              top: t === 8 ? 8 : null, right: r === 8 ? 8 : null,
              bottom: b === 8 ? 8 : null, left: l === 8 ? 8 : null,
              width: 14, height: 14,
              borderTop: t === 8 ? "1px solid var(--ink)" : null,
              borderRight: r === 8 ? "1px solid var(--ink)" : null,
              borderBottom: b === 8 ? "1px solid var(--ink)" : null,
              borderLeft: l === 8 ? "1px solid var(--ink)" : null,
            }} />
          );
        })}

        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", marginBottom: 16 }}>
          <span>BLUEPRINT — 01 / VESPA PX150E</span>
          <span>SCALE 1:8</span>
        </div>

        <div style={{ position: "relative", padding: "40px 0" }}>
          <VespaSilhouette width={520} color="var(--ink)" />
          {/* dimension lines */}
          <div style={{ position: "absolute", top: 30, left: 40, right: 40, borderTop: "1px solid var(--ink)", display: "flex", justifyContent: "space-between" }}>
            <span style={{ background: "var(--cream)", padding: "0 6px", fontFamily: "var(--f-mono)", fontSize: 10, marginTop: -8 }}>↤ 1,760 MM ↦</span>
          </div>
          <div style={{ position: "absolute", bottom: 30, left: 0, fontFamily: "var(--f-mono)", fontSize: 10 }}>
            ⌀ 254 MM
          </div>
          <div style={{ position: "absolute", bottom: 30, right: 0, fontFamily: "var(--f-mono)", fontSize: 10 }}>
            ⌀ 254 MM
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.1em", paddingTop: 16, borderTop: "1px solid var(--ink)" }}>
          {[["ENGINE", "150cc 2T"], ["TOP SPEED", "97 KM/H"], ["WEIGHT", "104 KG"], ["TRANS", "4-SPD"]].map(([k, v], i) => (
            <div key={i}>
              <div style={{ opacity: 0.5 }}>{k}</div>
              <div style={{ fontWeight: 700 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* SERVICES — table-like */}
    <div style={{ padding: "32px", borderBottom: "1px solid rgba(244,239,230,0.2)", position: "relative", zIndex: 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 24 }}>
        <h2 style={{ fontFamily: "var(--f-display)", fontSize: 56, margin: 0, letterSpacing: "-0.01em" }}>
          WORKSHOP <span style={{ color: "var(--red)" }}>MENU</span>
        </h2>
        <span style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.2em", opacity: 0.6 }}>UPDATED 2026.04</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "60px 1fr 2fr 120px 120px 60px", gap: 0 }}>
        {[
          ["01", "全車保養", "FULL SERVICE — Oil change, brake check, full inspection", "60 MIN", "NT$ 800", ""],
          ["02", "排氣定檢", "EMISSION INSPECTION — Government-certified test", "20 MIN", "NT$ 250", ""],
          ["03", "輪胎更換", "TIRE REPLACEMENT — Multiple brands available", "40 MIN", "FROM 1,200", ""],
          ["04", "電瓶更換", "BATTERY SWAP — On-the-spot service", "15 MIN", "FROM 1,500", ""],
          ["05", "老偉士整車翻修", "VESPA FULL RESTO — Frame-up, paint, mechanical", "30+ DAYS", "ESTIMATE", "★"],
          ["06", "機車托運", "BIKE TRANSPORT — Domestic shipping", "1–3 DAYS", "QUOTE", ""],
          ["07", "強制險代辦", "INSURANCE FILING — Compulsory liability", "SAME DAY", "BY LAW", ""],
        ].map((row, i) => (
          <React.Fragment key={i}>
            {row.map((cell, j) => (
              <div key={j} style={{
                padding: "16px 12px",
                borderTop: "1px solid rgba(244,239,230,0.2)",
                fontFamily: j === 1 ? "var(--f-serif)" : "var(--f-mono)",
                fontWeight: j === 1 ? 700 : 400,
                fontSize: j === 1 ? 18 : 12,
                letterSpacing: j === 1 ? "0.02em" : "0.1em",
                color: j === 0 ? "var(--red)" : (j === 5 ? "var(--brass)" : "var(--cream)"),
                textTransform: j === 2 ? "uppercase" : "none",
                opacity: j === 2 ? 0.7 : 1
              }}>
                {cell}
              </div>
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>

    {/* USED BIKES */}
    <div style={{ padding: "32px", position: "relative", zIndex: 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 20 }}>
        <h2 style={{ fontFamily: "var(--f-display)", fontSize: 56, margin: 0 }}>
          THE <span style={{ color: "var(--red)" }}>STABLE</span>
        </h2>
        <span style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.2em" }}>14 BIKES IN STOCK →</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        {[
          { name: "VESPA PX150E", year: "1978", price: "168,000", km: "32K KM" },
          { name: "SYM 野狼 125", year: "1982", price: "42,000", km: "58K KM" },
          { name: "YAMAHA RX-100", year: "1985", price: "78,000", km: "21K KM" },
        ].map((b, i) => (
          <div key={i} style={{ border: "1px solid rgba(244,239,230,0.3)", padding: 0, background: "rgba(244,239,230,0.03)" }}>
            <div style={{ background: i === 0 ? "var(--red)" : (i === 1 ? "var(--olive)" : "var(--brass)"), height: 160, position: "relative", overflow: "hidden" }}>
              <div style={{ position: "absolute", top: 10, left: 10, fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em", color: "var(--cream)" }}>
                LOT #{String(i + 1).padStart(3, "0")} / VINTAGE
              </div>
              <div style={{ position: "absolute", bottom: 8, right: 8 }}>
                <VespaSilhouette width={170} color="var(--cream)" />
              </div>
            </div>
            <div style={{ padding: 14, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
              <div>
                <div style={{ fontFamily: "var(--f-condensed)", fontWeight: 700, fontSize: 18, letterSpacing: "0.04em" }}>{b.name}</div>
                <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", opacity: 0.6 }}>YR. {b.year} · {b.km}</div>
              </div>
              <div style={{ fontFamily: "var(--f-display)", fontSize: 22, color: "var(--red)" }}>${b.price}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

window.V2Desktop = V2Desktop;
