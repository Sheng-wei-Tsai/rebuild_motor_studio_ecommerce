/* App shell — mobile-first single-page site with screen routing */

const { useState: useStateApp } = React;

const NAV_ITEMS = [
  { id: "home",     cn: "首頁",     en: "HOME" },
  { id: "services", cn: "服務",     en: "SERVICES" },
  { id: "shop",     cn: "商店",     en: "SHOP" },
  { id: "used",     cn: "二手車",   en: "USED" },
  { id: "booking",  cn: "預約",     en: "BOOK" },
  { id: "about",    cn: "關於",     en: "ABOUT" },
  { id: "contact",  cn: "聯絡",     en: "CONTACT" },
];

const TopBar = ({ page, setPage }) => (
  <>
    {/* utility ticker */}
    <div style={{
      background: "var(--ink)", color: "var(--cream)",
      padding: "6px 16px", display: "flex", justifyContent: "space-between",
      fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.18em", textTransform: "uppercase"
    }}>
      <span style={{ color: "#06C755" }}>● OPEN NOW</span>
      <span>EST. 2017 · TIANMU</span>
      <span>(02) 2873-5552</span>
    </div>
    {/* main nav */}
    <div style={{
      padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center",
      borderBottom: "1.5px solid var(--ink)", background: "var(--paper)", position: "sticky", top: 0, zIndex: 10
    }}>
      <button onClick={() => setPage("home")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}>
        <LogoWordmark height={32} />
      </button>
      <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
        <button style={{ background: "transparent", border: "1.5px solid var(--ink)", padding: "6px 10px", fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", cursor: "pointer" }}>EN / 中</button>
      </div>
    </div>
  </>
);

const TabBar = ({ page, setPage }) => (
  <div style={{
    position: "sticky", bottom: 0, zIndex: 10,
    background: "var(--paper)", borderTop: "1.5px solid var(--ink)",
    display: "grid", gridTemplateColumns: "repeat(5, 1fr)"
  }}>
    {[
      { id: "home", icon: "⌂", cn: "首頁" },
      { id: "services", icon: "🛠", cn: "服務" },
      { id: "used", icon: "🏍", cn: "二手" },
      { id: "shop", icon: "▦", cn: "商店" },
      { id: "booking", icon: "✎", cn: "預約" },
    ].map(t => (
      <button key={t.id} onClick={() => setPage(t.id)} style={{
        background: page === t.id ? "var(--ink)" : "transparent",
        color: page === t.id ? "var(--cream)" : "var(--ink)",
        border: "none", padding: "10px 4px", cursor: "pointer",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 2
      }}>
        <span style={{ fontSize: 16 }}>{t.icon}</span>
        <span style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.1em" }}>{t.cn}</span>
      </button>
    ))}
  </div>
);

const Footer = () => (
  <footer style={{
    background: "var(--ink)", color: "var(--cream)", padding: "32px 20px 80px",
    borderTop: "3px double var(--cream)"
  }}>
    <LogoBadge size={88} color="var(--cream)" bg="transparent" />
    <div style={{ marginTop: 16, fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 22 }}>
      好發達車業
    </div>
    <div style={{ fontFamily: "var(--f-display)", fontSize: 14, color: "var(--brass)", marginTop: 2 }}>
      HAOFADA MOTOR STUDIO · TIANMU
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 24, fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em" }}>
      <div>
        <div style={{ color: "var(--brass)", marginBottom: 8 }}>VISIT</div>
        <div style={{ fontFamily: "var(--f-serif)", fontSize: 13, lineHeight: 1.6, letterSpacing: 0 }}>
          天母東路 8 巷 99 號<br/>士林區 · 台北
        </div>
      </div>
      <div>
        <div style={{ color: "var(--brass)", marginBottom: 8 }}>HOURS</div>
        <div style={{ fontFamily: "var(--f-serif)", fontSize: 13, lineHeight: 1.6, letterSpacing: 0 }}>
          一~五 09:30–20:00<br/>六 09:30–17:00<br/>日公休
        </div>
      </div>
    </div>
    <div style={{ display: "flex", gap: 10, marginTop: 24, flexWrap: "wrap", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em" }}>
      <span>INSTAGRAM</span> <span>·</span> <span>FACEBOOK</span> <span>·</span> <span>LINE @haofada</span>
    </div>
    <div style={{ marginTop: 24, paddingTop: 16, borderTop: "1px solid rgba(244,239,230,0.2)", fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", opacity: 0.6 }}>
      © 2026 HAOFADA MOTOR STUDIO · 好發達車業
    </div>
  </footer>
);

const SiteApp = ({ embed = false }) => {
  const [page, setPage] = useStateApp("home");
  const [bikeId, setBikeId] = useStateApp(null);
  const go = (p, id) => { setPage(p); if (p === "bike") setBikeId(id); window.scrollTo && !embed && window.scrollTo(0, 0); };

  return (
    <div className="paper-grain" style={{ background: "var(--paper)", color: "var(--ink)", minHeight: embed ? "100%" : "100vh", position: "relative", overflow: embed ? "auto" : "visible" }}>
      <TopBar page={page} setPage={setPage} />
      {page === "home"     && <PageHome go={go} />}
      {page === "services" && <PageServices go={go} />}
      {page === "used"     && <PageUsed go={go} />}
      {page === "bike"     && <PageBikeDetail bikeId={bikeId} go={go} />}
      {page === "shop"     && <PageShop go={go} />}
      {page === "booking"  && <PageBooking go={go} />}
      {page === "about"    && <PageAbout />}
      {page === "contact"  && <PageContact />}
      <Footer />
      <TabBar page={page} setPage={setPage} />
      <LineWidget floating={!embed} />
    </div>
  );
};

window.SiteApp = SiteApp;
