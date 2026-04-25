/* Logo explorations — original redrawn + new alternatives */

const LogoExplorations = () => (
  <div className="paper-grain" style={{
    width: 1280, height: 720, background: "var(--paper)",
    padding: "32px 40px", color: "var(--ink)", fontFamily: "var(--f-sans)"
  }}>
    {/* header */}
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: "2px solid var(--ink)", paddingBottom: 12, marginBottom: 24 }}>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 36, margin: 0, letterSpacing: "0.02em" }}>
        標誌探索 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>LOGO STUDY</span>
      </h1>
      <span className="t-mono">— 6 CONCEPTS · OLD + NEW</span>
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20, alignItems: "stretch" }}>

      {/* 01 — Original redrawn (chop seal) */}
      <div style={{ border: "1.5px solid var(--ink)", padding: 20, background: "var(--cream)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 12 }}>01 / ORIGINAL — REDRAWN</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 180, background: "var(--paper)", marginBottom: 12, border: "1px dashed var(--gray-line)" }}>
          <LogoChop size={140} />
        </div>
        <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 16 }}>章印式 · CHOP SEAL</div>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 4 }}>
          Original red brushy mark, refined as a printer's chop. Honors the 1985 vibe.
        </div>
      </div>

      {/* 02 — Circular badge */}
      <div style={{ border: "1.5px solid var(--ink)", padding: 20, background: "var(--cream)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 12 }}>02 / NEW — WORKSHOP BADGE</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 180, background: "var(--paper)", marginBottom: 12, border: "1px dashed var(--gray-line)" }}>
          <LogoBadge size={170} />
        </div>
        <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 16 }}>圓形徽章 · WORKSHOP BADGE</div>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 4 }}>
          SYM/Yamaha-era circular badge. Curved type, square frame, Tianmu reference.
        </div>
      </div>

      {/* 03 — Wordmark lockup */}
      <div style={{ border: "1.5px solid var(--ink)", padding: 20, background: "var(--cream)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 12 }}>03 / NEW — HORIZONTAL LOCKUP</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 180, background: "var(--paper)", marginBottom: 12, border: "1px dashed var(--gray-line)" }}>
          <LogoWordmark height={56} />
        </div>
        <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 16 }}>橫式組合 · WORDMARK</div>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 4 }}>
          Compact lockup for header use. Mark + Chinese name + EN tagline.
        </div>
      </div>

      {/* 04 — Stencil monogram */}
      <div style={{ border: "1.5px solid var(--ink)", padding: 20, background: "var(--ink)", color: "var(--cream)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 12 }}>04 / NEW — STENCIL HFD</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 180, background: "rgba(244,239,230,0.05)", marginBottom: 12, border: "1px dashed rgba(244,239,230,0.3)" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: "var(--f-stencil)", fontSize: 72, lineHeight: 1, color: "var(--cream)", letterSpacing: "0.05em" }}>HFD</div>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.3em", color: "var(--brass)", marginTop: 4 }}>· MOTOR STUDIO ·</div>
          </div>
        </div>
        <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 16 }}>軍事字體 · STENCIL MONOGRAM</div>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "rgba(244,239,230,0.6)", marginTop: 4 }}>
          For merch, tee shirts, garage signage. Crate-stencil heritage.
        </div>
      </div>

      {/* 05 — Plate / sign */}
      <div style={{ border: "1.5px solid var(--ink)", padding: 20, background: "var(--cream)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 12 }}>05 / NEW — LICENSE PLATE</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 180, background: "var(--paper)", marginBottom: 12, border: "1px dashed var(--gray-line)" }}>
          <div style={{
            background: "var(--red)", color: "var(--cream)", padding: "12px 24px",
            border: "3px solid var(--cream)", boxShadow: "0 0 0 3px var(--red)",
            fontFamily: "var(--f-display)", fontSize: 36, letterSpacing: "0.08em",
            display: "flex", flexDirection: "column", alignItems: "center"
          }}>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.3em" }}>TPE · 北市</div>
            <div>HFD-1985</div>
          </div>
        </div>
        <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 16 }}>車牌風格 · PLATE-STYLE</div>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 4 }}>
          Plate motif. References Taiwanese moto registration culture.
        </div>
      </div>

      {/* 06 — Stamp / postage */}
      <div style={{ border: "1.5px solid var(--ink)", padding: 20, background: "var(--cream)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 12 }}>06 / NEW — POSTAGE</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 180, background: "var(--paper)", marginBottom: 12, border: "1px dashed var(--gray-line)" }}>
          <div style={{
            width: 120, height: 150, background: "var(--cream)",
            border: "2px solid var(--ink)",
            backgroundImage: "radial-gradient(circle at 0 0, var(--paper) 5px, transparent 5px), radial-gradient(circle at 100% 0, var(--paper) 5px, transparent 5px), radial-gradient(circle at 0 100%, var(--paper) 5px, transparent 5px), radial-gradient(circle at 100% 100%, var(--paper) 5px, transparent 5px)",
            padding: 8, position: "relative"
          }}>
            <div style={{ border: "1.5px solid var(--ink)", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 4 }}>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 7, letterSpacing: "0.15em", color: "var(--red)" }}>MOTOR · 1985</div>
              <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 36, lineHeight: 1, color: "var(--red)" }}>好</div>
              <div style={{ fontFamily: "var(--f-display)", fontSize: 11, marginTop: 2 }}>HAOFADA</div>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 6, letterSpacing: "0.2em", color: "var(--gray-oil)" }}>TIANMU · TPE</div>
            </div>
          </div>
        </div>
        <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 16 }}>郵票徽章 · POSTAGE</div>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 4 }}>
          Collectable, sticker-friendly mark. Great on packaging and Instagram.
        </div>
      </div>

    </div>

    {/* footer note */}
    <div style={{ marginTop: 20, padding: 14, border: "1.5px dashed var(--ink)", display: "flex", justifyContent: "space-between", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em" }}>
      <span>★ RECOMMENDED PRIMARY: 03 (WORDMARK) FOR SITE HEADER</span>
      <span>★ SECONDARY MARK: 02 (BADGE) FOR MERCH & FOOTER</span>
      <span>★ STAMP: 01 (CHOP) FOR ACCENTS</span>
    </div>
  </div>
);

window.LogoExplorations = LogoExplorations;
