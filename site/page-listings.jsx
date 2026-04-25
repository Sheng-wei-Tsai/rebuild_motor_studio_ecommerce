/* Bike card + Page sections: Services, Used, Booking, Shop, About */

const BikeCard = ({ bike, go, compact = false }) => (
  <div
    onClick={() => go && go("bike", bike.id)}
    style={{
      flex: compact ? "0 0 240px" : "1",
      background: "var(--cream)", border: "1.5px solid var(--ink)",
      cursor: go ? "pointer" : "default",
      display: "flex", flexDirection: "column"
    }}
  >
    <div style={{ background: bike.color, padding: "10px 12px", borderBottom: "1.5px solid var(--ink)", color: "var(--cream)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.2em" }}>LOT #{String(bike.id).padStart(3,"0")}</span>
      <span style={{ fontFamily: "var(--f-stencil)", fontSize: 11, letterSpacing: "0.1em" }}>FOR SALE · {bike.condition}級</span>
    </div>
    <div style={{ background: "var(--paper)", padding: "16px 8px", textAlign: "center", borderBottom: "1.5px solid var(--ink)" }}>
      <BikeIllustration brand={bike.brand} width={compact ? 200 : 260} color="var(--ink)" />
    </div>
    <div style={{ padding: 12, flex: 1 }}>
      <div style={{ fontFamily: "var(--f-display)", fontSize: 14, color: BRANDS.find(b => b.name === bike.brand)?.color }}>
        {bike.brand}
      </div>
      <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 18, lineHeight: 1.1 }}>{bike.cn}</div>
      <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 2 }}>
        {bike.year} · {bike.cc}cc · {bike.km.toLocaleString()}KM
      </div>
      <div style={{ fontFamily: "var(--f-display)", fontSize: 22, color: "var(--red)", marginTop: 8 }}>
        NT$ {bike.price.toLocaleString()}
      </div>
    </div>
  </div>
);

/* SERVICES PAGE */
const PageServices = ({ go }) => (
  <div data-screen-label="Services Page">
    <section style={{ padding: "24px 20px", borderBottom: "1.5px solid var(--ink)" }}>
      <div className="t-mono" style={{ color: "var(--red)", marginBottom: 6 }}>SERVICES · 服務項目</div>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 48, margin: 0, lineHeight: 0.9 }}>
        我們的<br/>服務 <span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>MENU</span>
      </h1>
      <p style={{ fontFamily: "var(--f-serif)", fontSize: 13, lineHeight: 1.7, color: "var(--ink-soft)", margin: "12px 0 0" }}>
        從日常通勤車保養到老車整車翻修，全品牌均可服務。
      </p>
    </section>

    <section style={{ padding: "20px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {SERVICES.map((s) => (
          <div key={s.id} style={{
            background: "var(--cream)", border: "1.5px solid var(--ink)", padding: 16,
            display: "grid", gridTemplateColumns: "60px 1fr auto", gap: 14, alignItems: "center"
          }}>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 40, color: "var(--red)", lineHeight: 1 }}>{s.id}</div>
            <div>
              <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 20 }}>{s.cn}</div>
              <div style={{ fontFamily: "var(--f-condensed)", fontSize: 11, letterSpacing: "0.18em", color: "var(--gray-oil)", marginTop: 2 }}>{s.en}</div>
              <div style={{ fontFamily: "var(--f-serif)", fontSize: 13, marginTop: 6, color: "var(--ink-soft)" }}>{s.desc}</div>
              <div style={{ display: "flex", gap: 8, marginTop: 8, fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em" }}>
                <span className="chip" style={{ fontSize: 9, padding: "2px 8px" }}>{s.time}</span>
                <span className="chip" style={{ fontSize: 9, padding: "2px 8px", color: "var(--red)", borderColor: "var(--red)" }}>{s.brands}</span>
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontFamily: "var(--f-display)", fontSize: 18, color: "var(--ink)" }}>{s.price}</div>
              <button onClick={() => go("booking")} style={{
                marginTop: 8, background: "var(--ink)", color: "var(--cream)", border: "none",
                padding: "6px 10px", fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", cursor: "pointer"
              }}>預約 →</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  </div>
);

/* USED BIKES LISTING */
const PageUsed = ({ go }) => {
  const [filter, setFilter] = useState2("ALL");
  const filtered = filter === "ALL" ? USED_BIKES : USED_BIKES.filter(b => b.brand === filter);
  return (
    <div data-screen-label="Used Bikes Page">
      <section style={{ padding: "24px 20px", borderBottom: "1.5px solid var(--ink)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 6 }}>USED BIKES · 二手車</div>
        <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 48, margin: 0, lineHeight: 0.9 }}>
          二手好車 <br/><span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>THE STABLE</span>
        </h1>
        <p style={{ fontFamily: "var(--f-serif)", fontSize: 13, lineHeight: 1.6, color: "var(--ink-soft)", marginTop: 10 }}>
          師傅嚴選、整理過後才上架。<br/>Hand-picked, mechanic-restored. Every bike tested.
        </p>
      </section>

      {/* Filter chips */}
      <section style={{ padding: "14px 20px", borderBottom: "1.5px solid var(--ink)", overflowX: "auto" }} className="no-scrollbar">
        <div style={{ display: "flex", gap: 6 }}>
          {["ALL", ...BRANDS.map(b => b.name)].map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              flex: "0 0 auto",
              background: filter === f ? "var(--ink)" : "var(--cream)",
              color: filter === f ? "var(--cream)" : "var(--ink)",
              border: "1.5px solid var(--ink)",
              padding: "6px 14px", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em",
              cursor: "pointer", borderRadius: 999
            }}>
              {f === "ALL" ? `全部 ${USED_BIKES.length}` : f}
            </button>
          ))}
        </div>
      </section>

      <section style={{ padding: "20px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {filtered.map(b => <BikeCard key={b.id} bike={b} go={go} />)}
        </div>
      </section>
    </div>
  );
};

/* BIKE DETAIL */
const PageBikeDetail = ({ bikeId, go }) => {
  const bike = USED_BIKES.find(b => b.id === bikeId) || USED_BIKES[0];
  return (
    <div data-screen-label="Bike Detail">
      <section style={{ padding: "16px 20px 0" }}>
        <button onClick={() => go("used")} style={{ background: "transparent", border: "none", fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.15em", cursor: "pointer", padding: 0 }}>
          ← BACK TO LISTING
        </button>
      </section>
      <section style={{ padding: "16px 20px" }}>
        <div style={{ background: bike.color, padding: 24, color: "var(--cream)", border: "1.5px solid var(--ink)", textAlign: "center", position: "relative" }}>
          <div style={{ position: "absolute", top: 10, left: 12, fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em" }}>
            LOT #{String(bike.id).padStart(3,"0")}
          </div>
          <div style={{ position: "absolute", top: 10, right: 12, fontFamily: "var(--f-stencil)", fontSize: 14, letterSpacing: "0.1em" }}>
            FOR SALE
          </div>
          <div style={{ paddingTop: 24 }}>
            <BikeIllustration brand={bike.brand} width={300} color="var(--cream)" />
          </div>
        </div>
        <div style={{ padding: "20px 0" }}>
          <div style={{ fontFamily: "var(--f-display)", fontSize: 16, color: BRANDS.find(b => b.name === bike.brand)?.color }}>{bike.brand}</div>
          <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 38, margin: "4px 0", lineHeight: 0.95 }}>
            {bike.cn}
          </h1>
          <div style={{ fontFamily: "var(--f-condensed)", fontSize: 14, letterSpacing: "0.15em", color: "var(--gray-oil)" }}>{bike.en}</div>
          <div style={{ fontFamily: "var(--f-display)", fontSize: 36, color: "var(--red)", marginTop: 12 }}>
            NT$ {bike.price.toLocaleString()}
          </div>
        </div>
        {/* Spec table */}
        <div style={{ border: "1.5px solid var(--ink)", background: "var(--cream)" }}>
          {[
            ["年份 YEAR", bike.year],
            ["排氣量 CC", `${bike.cc}cc`],
            ["里程 MILEAGE", `${bike.km.toLocaleString()} km`],
            ["車況 CONDITION", `${bike.condition} 級 (${bike.condition === "A" ? "極佳" : bike.condition === "B" ? "良好" : "尚可"})`],
            ["品牌 BRAND", bike.brand],
          ].map(([k, v], i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: i < 4 ? "1px solid var(--gray-line)" : "none", fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em" }}>
              <span style={{ color: "var(--gray-oil)" }}>{k}</span>
              <span style={{ fontWeight: 700, color: "var(--ink)" }}>{v}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
          {bike.tags.map(t => <span key={t} className="chip" style={{ background: "var(--paper-warm)" }}>{t}</span>)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
          <button className="btn btn-red" style={{ justifyContent: "center" }}>預約看車 →</button>
          <button className="btn btn-ghost" style={{ justifyContent: "center" }}>LINE 詢問</button>
        </div>
      </section>
    </div>
  );
};

window.BikeCard = BikeCard;
window.PageServices = PageServices;
window.PageUsed = PageUsed;
window.PageBikeDetail = PageBikeDetail;
