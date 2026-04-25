/* Desktop site shell — 1280-wide presentation that wraps the mobile-first content
   with desktop chrome (top nav with full menu, wider hero) */

const DesktopSite = () => {
  const [page, setPage] = useStateApp("home");
  const [bikeId, setBikeId] = useStateApp(null);
  const go = (p, id) => { setPage(p); if (p === "bike") setBikeId(id); };

  return (
    <div className="paper-grain" style={{ background: "var(--paper)", color: "var(--ink)", minHeight: "100vh", fontFamily: "var(--f-sans)" }}>
      {/* utility ticker */}
      <div style={{
        background: "var(--ink)", color: "var(--cream)",
        padding: "10px 40px", display: "flex", justifyContent: "space-between",
        fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase"
      }}>
        <span style={{ color: "#06C755" }}>● OPEN NOW · 09:30 — 20:00</span>
        <span>EST. 2017 · TIANMU · TPE · SNAP-ON · WÜRTH</span>
        <span>(02) 2873-5552 · LINE @haofada</span>
      </div>
      {/* main nav */}
      <div style={{
        padding: "20px 40px", display: "flex", justifyContent: "space-between", alignItems: "center",
        borderBottom: "1.5px solid var(--ink)", background: "var(--paper)", position: "sticky", top: 0, zIndex: 10
      }}>
        <button onClick={() => setPage("home")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}>
          <LogoWordmark height={44} />
        </button>
        <nav style={{ display: "flex", gap: 28, fontFamily: "var(--f-condensed)", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.18em", fontWeight: 700 }}>
          {NAV_ITEMS.map(n => (
            <button key={n.id} onClick={() => go(n.id)} style={{
              background: "transparent", border: "none", cursor: "pointer",
              color: page === n.id ? "var(--red)" : "var(--ink)",
              padding: "4px 0", borderBottom: page === n.id ? "2px solid var(--red)" : "2px solid transparent"
            }}>
              {n.cn} / {n.en}
            </button>
          ))}
        </nav>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={{ background: "transparent", border: "1.5px solid var(--ink)", padding: "8px 12px", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", cursor: "pointer" }}>EN / 中</button>
          <button onClick={() => go("booking")} className="btn btn-red" style={{ padding: "8px 14px", fontSize: 12 }}>立即預約 →</button>
        </div>
      </div>

      {/* Content (re-uses mobile components, but in wider container) */}
      <div style={{ maxWidth: 1280, margin: "0 auto" }}>
        {page === "home"     && <PageHome go={go} />}
        {page === "services" && <PageServices go={go} />}
        {page === "used"     && <PageUsed go={go} />}
        {page === "bike"     && <PageBikeDetail bikeId={bikeId} go={go} />}
        {page === "shop"     && <PageShop go={go} />}
        {page === "booking"  && <PageBooking go={go} />}
        {page === "about"    && <PageAbout />}
        {page === "contact"  && <PageContact />}
      </div>
      <Footer />
      <LineWidget floating={true} />
    </div>
  );
};

window.DesktopSite = DesktopSite;
