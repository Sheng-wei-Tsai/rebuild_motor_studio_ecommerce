/* Mobile versions of the three variations — iPhone width 390 */

const V1Mobile = () => (
  <div className="paper-grain" style={{
    width: 390, height: 844, background: "var(--paper)",
    color: "var(--ink)", overflow: "hidden", position: "relative", fontFamily: "var(--f-sans)"
  }}>
    {/* status bar */}
    <div style={{ height: 44, padding: "0 20px", display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "var(--f-mono)", fontSize: 12, fontWeight: 600 }}>
      <span>9:41</span><span>● ● ●</span>
    </div>
    {/* nav */}
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 20px", borderBottom: "1.5px solid var(--ink)" }}>
      <LogoWordmark height={32} />
      <span style={{ fontFamily: "var(--f-mono)", fontSize: 18 }}>≡</span>
    </div>
    {/* hero */}
    <div style={{ padding: "20px" }}>
      <div className="chip" style={{ background: "var(--red)", color: "var(--cream)", borderColor: "var(--red)", marginBottom: 12 }}>SINCE 1985 · 老偉士專修</div>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 60, lineHeight: 0.9, margin: 0, letterSpacing: "0.02em" }}>
        騎得順心，<br/>安心隨行
      </h1>
      <div style={{ fontFamily: "var(--f-display)", fontSize: 22, color: "var(--red)", marginTop: 8 }}>RIDE EASY. ARRIVE SAFE.</div>
      <div style={{ marginTop: 16, background: "var(--cream)", border: "1.5px solid var(--ink)", padding: 12 }}>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.2em", marginBottom: 4 }}>FIG.01 — VESPA PX150</div>
        <VespaSilhouette width={320} />
      </div>
      <button className="btn btn-red" style={{ width: "100%", justifyContent: "center", marginTop: 14 }}>立即預約 BOOK NOW →</button>
    </div>
    {/* marquee */}
    <div style={{ background: "var(--ink)", color: "var(--cream)", padding: "10px 0", overflow: "hidden", borderTop: "1.5px solid var(--ink)" }}>
      <div className="marquee-track" style={{ fontFamily: "var(--f-display)", fontSize: 18 }}>
        {[...Array(2)].map((_, i) => (
          <div key={i} style={{ display: "flex", gap: 24, paddingRight: 24 }}>
            {["維修保養", "排氣定檢", "二手買賣", "道路救援", "強制險"].map((t, j) => (
              <span key={j} style={{ display: "flex", alignItems: "center", gap: 24 }}>
                <span style={{ color: "var(--red)" }}>★</span> {t}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
    {/* services preview */}
    <div style={{ padding: 20 }}>
      <div className="t-mono" style={{ marginBottom: 6 }}>— SECTION 01 / SERVICES</div>
      <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 32, margin: 0 }}>服務 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>SERVICES</span></h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14 }}>
        {[
          { num: "01", cn: "全車保養" },
          { num: "02", cn: "排氣定檢" },
          { num: "03", cn: "老偉士翻修" },
          { num: "04", cn: "強制險代辦" },
        ].map((s, i) => (
          <div key={i} style={{ border: "1.5px solid var(--ink)", padding: 12, background: i === 2 ? "var(--red)" : "var(--cream)", color: i === 2 ? "var(--cream)" : "var(--ink)" }}>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 22 }}>{s.num}</div>
            <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 16, marginTop: 4 }}>{s.cn}</div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const V2Mobile = () => (
  <div style={{
    width: 390, height: 844, background: "var(--ink)", color: "var(--cream)",
    overflow: "hidden", position: "relative", fontFamily: "var(--f-sans)"
  }}>
    <div style={{
      position: "absolute", inset: 0,
      backgroundImage: "linear-gradient(rgba(244,239,230,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(244,239,230,0.04) 1px, transparent 1px)",
      backgroundSize: "24px 24px", pointerEvents: "none"
    }} />
    <div style={{ height: 44, padding: "0 20px", display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "var(--f-mono)", fontSize: 12, fontWeight: 600, position: "relative", zIndex: 1 }}>
      <span>9:41</span><span>● ● ●</span>
    </div>
    <div style={{ padding: "10px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(244,239,230,0.2)", position: "relative", zIndex: 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <LogoBadge size={40} color="var(--cream)" bg="transparent" />
        <div>
          <div style={{ fontFamily: "var(--f-display)", fontSize: 18 }}>HAOFADA</div>
          <div style={{ fontFamily: "var(--f-mono)", fontSize: 8, letterSpacing: "0.25em", opacity: 0.6 }}>MOTOR · STUDIO</div>
        </div>
      </div>
      <span style={{ fontFamily: "var(--f-mono)", fontSize: 18 }}>≡</span>
    </div>
    <div style={{ padding: 20, position: "relative", zIndex: 1 }}>
      <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em", color: "var(--red)", marginBottom: 10 }}>[ FILE — 001 / EST. 2017 ]</div>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 52, lineHeight: 0.9, margin: 0 }}>
        老偉士的<br/><span style={{ color: "var(--red)" }}>第二人生</span>
      </h1>
      <div style={{ fontFamily: "var(--f-display)", fontSize: 18, color: "var(--brass)", marginTop: 8 }}>A SECOND LIFE FOR<br/>VINTAGE SCOOTERS</div>
      <div style={{ background: "var(--cream)", color: "var(--ink)", padding: 12, marginTop: 14, position: "relative" }}>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", marginBottom: 4, display: "flex", justifyContent: "space-between" }}>
          <span>BLUEPRINT — 01 / VESPA PX150E</span><span>1:12</span>
        </div>
        <VespaSilhouette width={320} color="var(--ink)" />
      </div>
      <button className="btn btn-red" style={{ width: "100%", justifyContent: "center", marginTop: 14 }}>BOOK SERVICE →</button>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 16, fontFamily: "var(--f-mono)", fontSize: 10 }}>
        <div><div style={{ color: "var(--red)" }}>YEARS</div><div style={{ fontFamily: "var(--f-display)", fontSize: 24 }}>30+</div></div>
        <div><div style={{ color: "var(--red)" }}>BIKES</div><div style={{ fontFamily: "var(--f-display)", fontSize: 24 }}>12K</div></div>
        <div><div style={{ color: "var(--red)" }}>RESTORED</div><div style={{ fontFamily: "var(--f-display)", fontSize: 24 }}>340</div></div>
      </div>
    </div>
  </div>
);

const V3Mobile = () => (
  <div className="paper-grain" style={{
    width: 390, height: 844, background: "var(--cream)", color: "var(--ink)",
    overflow: "hidden", position: "relative", fontFamily: "var(--f-sans)"
  }}>
    <div style={{ height: 44, padding: "0 20px", display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "var(--f-mono)", fontSize: 12, fontWeight: 600 }}>
      <span>9:41</span><span>● ● ●</span>
    </div>
    <div style={{ padding: "8px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1.5px solid var(--ink)" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <div style={{ width: 30, height: 36, background: "var(--red)", color: "var(--cream)", fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>好</div>
        <div>
          <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 16, letterSpacing: "0.04em" }}>好發達車業</div>
          <div style={{ fontFamily: "var(--f-mono)", fontSize: 8, letterSpacing: "0.25em" }}>HAOFADA · MOTOR · STUDIO</div>
        </div>
      </div>
      <span style={{ fontFamily: "var(--f-mono)", fontSize: 18 }}>≡</span>
    </div>
    <div style={{ padding: "16px" }}>
      <div style={{ background: "var(--cream)", border: "1.5px solid var(--ink)", boxShadow: "8px 8px 0 var(--red)", overflow: "hidden" }}>
        {/* postcard image */}
        <div style={{ height: 220, background: "linear-gradient(180deg, #E8C97A 0%, #DBA84F 50%, #C8261D 100%)", position: "relative", borderBottom: "1.5px solid var(--ink)", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: 24, right: 32, width: 60, height: 60, borderRadius: "50%", background: "var(--cream)", boxShadow: "0 0 0 6px rgba(244,239,230,0.25)" }} />
          <svg viewBox="0 0 360 220" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
            <polygon points="0,160 90,80 170,140 240,70 330,150 360,120 360,220 0,220" fill="var(--olive)" opacity="0.85" />
            <polygon points="0,180 60,130 140,170 230,120 300,170 360,150 360,220 0,220" fill="var(--ink)" opacity="0.7" />
            <polygon points="0,220 360,220 230,170 140,170" fill="var(--ink)" />
          </svg>
          <div style={{ position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)" }}>
            <VespaSilhouette width={170} color="var(--ink)" />
          </div>
          <div style={{ position: "absolute", top: 14, left: 14, fontFamily: "var(--f-stencil)", fontSize: 16, color: "var(--cream)", lineHeight: 1 }}>
            GREETINGS<br/>FROM TIANMU
          </div>
        </div>
        <div style={{ padding: "20px 18px" }}>
          <div className="t-mono" style={{ color: "var(--red)", marginBottom: 8 }}>EST. 2017 · TIANMU</div>
          <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 44, lineHeight: 0.9, margin: 0 }}>
            騎得順心，<br/><span style={{ color: "var(--red)" }}>安心</span>隨行
          </h1>
          <div style={{ fontFamily: "var(--f-display)", fontSize: 16, marginTop: 6 }}>RIDE EASY. ARRIVE SAFE.</div>
          <p style={{ fontFamily: "var(--f-serif)", fontSize: 12, lineHeight: 1.6, color: "var(--ink-soft)", margin: "10px 0 14px" }}>
            天母街角的小店，從通勤車保養到老偉士整車翻新，每個細節都用心對待。
          </p>
          <button className="btn btn-red" style={{ width: "100%", justifyContent: "center" }}>立即預約 →</button>
        </div>
      </div>
    </div>
  </div>
);

Object.assign(window, { V1Mobile, V2Mobile, V3Mobile });
