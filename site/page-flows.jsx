/* Booking flow + Shop + About + Contact pages */

const PageBooking = ({ go }) => {
  const [step, setStep] = useState2(1);
  const [data, setData] = useState2({ service: "", brand: "", model: "", date: "", time: "", name: "", phone: "", line: "" });
  const update = (k, v) => setData(d => ({ ...d, [k]: v }));

  return (
    <div data-screen-label="Booking Page">
      <section style={{ padding: "24px 20px", borderBottom: "1.5px solid var(--ink)" }}>
        <div className="t-mono" style={{ color: "var(--red)", marginBottom: 6 }}>BOOKING · 線上預約</div>
        <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 44, margin: 0, lineHeight: 0.9 }}>
          預約進廠 <br/><span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>BOOK A SLOT</span>
        </h1>
        {/* Stepper */}
        <div style={{ display: "flex", gap: 6, marginTop: 18 }}>
          {[1,2,3,4].map(n => (
            <div key={n} style={{
              flex: 1, height: 4,
              background: n <= step ? "var(--red)" : "var(--gray-line)"
            }} />
          ))}
        </div>
        <div style={{ marginTop: 6, fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", color: "var(--gray-oil)" }}>
          STEP {step} / 4 — {["SERVICE", "VEHICLE", "DATETIME", "CONFIRM"][step-1]}
        </div>
      </section>

      <section style={{ padding: "20px" }}>
        {step === 1 && (
          <div>
            <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 24, margin: "0 0 12px" }}>選擇服務</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {SERVICES.slice(0,6).map(s => (
                <button key={s.id} onClick={() => { update("service", s.cn); setStep(2); }} style={{
                  background: data.service === s.cn ? "var(--red)" : "var(--cream)",
                  color: data.service === s.cn ? "var(--cream)" : "var(--ink)",
                  border: "1.5px solid var(--ink)", padding: 14, textAlign: "left", cursor: "pointer",
                  display: "flex", flexDirection: "column", gap: 4, minHeight: 100
                }}>
                  <span style={{ fontFamily: "var(--f-display)", fontSize: 18 }}>{s.id}</span>
                  <span style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 16 }}>{s.cn}</span>
                  <span style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.1em", marginTop: "auto" }}>{s.price}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {step === 2 && (
          <div>
            <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 24, margin: "0 0 12px" }}>車輛資訊</h2>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", marginBottom: 6 }}>BRAND · 品牌</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                {BRANDS.map(b => (
                  <button key={b.id} onClick={() => update("brand", b.name)} style={{
                    background: data.brand === b.name ? b.color : "var(--cream)",
                    color: data.brand === b.name ? "var(--cream)" : "var(--ink)",
                    border: "1.5px solid var(--ink)", padding: "10px 6px", cursor: "pointer",
                    fontFamily: "var(--f-display)", fontSize: 12
                  }}>{b.name}</button>
                ))}
              </div>
            </div>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", marginBottom: 6 }}>MODEL & YEAR · 車型年份</div>
              <input value={data.model} onChange={e => update("model", e.target.value)} placeholder="e.g. 野狼 125 · 1985" style={{
                width: "100%", padding: "12px 14px", border: "1.5px solid var(--ink)", background: "var(--cream)",
                fontFamily: "var(--f-sans)", fontSize: 14, outline: "none"
              }} />
            </div>
            <button onClick={() => setStep(3)} disabled={!data.brand} className="btn btn-red" style={{ width: "100%", justifyContent: "center", opacity: data.brand ? 1 : 0.4 }}>
              繼續 NEXT →
            </button>
          </div>
        )}
        {step === 3 && (
          <div>
            <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 24, margin: "0 0 12px" }}>選擇時間</h2>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", marginBottom: 6 }}>DATE · 日期</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 14 }}>
              {["04/26 六","04/28 一","04/29 二","04/30 三","05/01 四","05/02 五","05/05 一","05/06 二"].map(d => (
                <button key={d} onClick={() => update("date", d)} style={{
                  background: data.date === d ? "var(--ink)" : "var(--cream)",
                  color: data.date === d ? "var(--cream)" : "var(--ink)",
                  border: "1.5px solid var(--ink)", padding: "10px 4px", cursor: "pointer",
                  fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.05em"
                }}>{d}</button>
              ))}
            </div>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.15em", marginBottom: 6 }}>TIME · 時段</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              {["10:00","11:00","13:30","14:30","16:00","17:00"].map(t => (
                <button key={t} onClick={() => update("time", t)} style={{
                  background: data.time === t ? "var(--red)" : "var(--cream)",
                  color: data.time === t ? "var(--cream)" : "var(--ink)",
                  border: "1.5px solid var(--ink)", padding: "10px 4px", cursor: "pointer",
                  fontFamily: "var(--f-display)", fontSize: 16
                }}>{t}</button>
              ))}
            </div>
            <button onClick={() => setStep(4)} disabled={!data.date || !data.time} className="btn btn-red" style={{ width: "100%", justifyContent: "center", marginTop: 16, opacity: (data.date && data.time) ? 1 : 0.4 }}>
              繼續 NEXT →
            </button>
          </div>
        )}
        {step === 4 && (
          <div>
            <h2 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 24, margin: "0 0 12px" }}>確認預約</h2>
            <div className="ticket" style={{ padding: "20px 24px", marginBottom: 16 }}>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.2em", color: "var(--red)", marginBottom: 8 }}>★ BOOKING TICKET · 預約單 ★</div>
              <div style={{ borderBottom: "1.5px dashed var(--ink)", paddingBottom: 8, marginBottom: 8 }}>
                <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 22 }}>{data.service}</div>
                <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 2 }}>
                  {data.brand} {data.model}
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em" }}>
                <div><span style={{ color: "var(--gray-oil)" }}>DATE</span><br/><strong>{data.date}</strong></div>
                <div><span style={{ color: "var(--gray-oil)" }}>TIME</span><br/><strong>{data.time}</strong></div>
              </div>
            </div>
            <input value={data.name} onChange={e => update("name", e.target.value)} placeholder="姓名 · NAME" style={{ width: "100%", padding: "12px 14px", border: "1.5px solid var(--ink)", background: "var(--cream)", fontFamily: "var(--f-sans)", fontSize: 14, marginBottom: 8, outline: "none" }} />
            <input value={data.phone} onChange={e => update("phone", e.target.value)} placeholder="電話 · PHONE" style={{ width: "100%", padding: "12px 14px", border: "1.5px solid var(--ink)", background: "var(--cream)", fontFamily: "var(--f-sans)", fontSize: 14, marginBottom: 8, outline: "none" }} />
            <input value={data.line} onChange={e => update("line", e.target.value)} placeholder="LINE ID（選填）" style={{ width: "100%", padding: "12px 14px", border: "1.5px solid var(--ink)", background: "var(--cream)", fontFamily: "var(--f-sans)", fontSize: 14, marginBottom: 12, outline: "none" }} />
            <button className="btn btn-red" style={{ width: "100%", justifyContent: "center" }}>確認預約 CONFIRM →</button>
            <p style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.1em", color: "var(--gray-oil)", textAlign: "center", marginTop: 10 }}>
              提交後會收到 LINE 確認訊息 · CONFIRMATION VIA LINE
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

const PageShop = ({ go }) => (
  <div data-screen-label="Shop Page">
    <section style={{ padding: "24px 20px", borderBottom: "1.5px solid var(--ink)" }}>
      <div className="t-mono" style={{ color: "var(--red)", marginBottom: 6 }}>SHOP · 商店</div>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 44, margin: 0, lineHeight: 0.9 }}>
        零件配件 <br/><span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>PARTS & GEAR</span>
      </h1>
      <p style={{ fontFamily: "var(--f-serif)", fontSize: 13, lineHeight: 1.6, color: "var(--ink-soft)", marginTop: 10 }}>
        原廠零件 · 復古配件 · 老車專用 OEM<br/>OEM parts and vintage gear, hand-picked.
      </p>
    </section>
    <section style={{ padding: "20px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {PARTS.map(p => (
          <div key={p.id} style={{ background: "var(--cream)", border: "1.5px solid var(--ink)", display: "flex", flexDirection: "column" }}>
            <div style={{ background: "var(--paper-warm)", padding: 16, height: 120, display: "flex", alignItems: "center", justifyContent: "center", borderBottom: "1.5px solid var(--ink)", position: "relative" }}>
              <div style={{ position: "absolute", top: 6, left: 8, fontFamily: "var(--f-mono)", fontSize: 8, letterSpacing: "0.2em", color: "var(--gray-oil)" }}>
                #{p.id.toUpperCase()}
              </div>
              <div style={{
                width: 80, height: 80, background: "var(--ink)",
                borderRadius: p.cat === "電系" ? 0 : (p.cat === "輪胎" ? "50%" : 8),
                display: "flex", alignItems: "center", justifyContent: "center",
                color: "var(--cream)", fontFamily: "var(--f-display)", fontSize: 12, padding: 6, textAlign: "center"
              }}>
                {p.cat}
              </div>
            </div>
            <div style={{ padding: 12, flex: 1, display: "flex", flexDirection: "column" }}>
              <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", color: "var(--red)" }}>{p.brand}</div>
              <div style={{ fontFamily: "var(--f-serif)", fontWeight: 700, fontSize: 14, marginTop: 4 }}>{p.cn}</div>
              <div style={{ fontFamily: "var(--f-condensed)", fontSize: 10, letterSpacing: "0.15em", color: "var(--gray-oil)", marginTop: 2 }}>{p.en}</div>
              <div style={{ marginTop: "auto", paddingTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontFamily: "var(--f-display)", fontSize: 18, color: "var(--red)" }}>${p.price}</div>
                <button style={{ background: "var(--ink)", color: "var(--cream)", border: "none", padding: "6px 10px", fontFamily: "var(--f-mono)", fontSize: 10, letterSpacing: "0.1em", cursor: "pointer" }}>+ ADD</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  </div>
);

const PageAbout = () => (
  <div data-screen-label="About Page">
    <section style={{ padding: "24px 20px", borderBottom: "1.5px solid var(--ink)" }}>
      <div className="t-mono" style={{ color: "var(--red)", marginBottom: 6 }}>ABOUT · 關於我們</div>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 44, margin: 0, lineHeight: 0.9 }}>
        三十年的<br/>天母老店
      </h1>
      <div style={{ fontFamily: "var(--f-display)", fontSize: 18, color: "var(--red)", marginTop: 8 }}>30 YEARS IN TIANMU</div>
    </section>
    <section style={{ padding: "20px" }}>
      <p style={{ fontFamily: "var(--f-serif)", fontSize: 14, lineHeight: 1.8, color: "var(--ink-soft)" }}>
        從 1985 年的小修車鋪開始，好發達車業在天母街角默默經營了三十年。<br/><br/>
        當年隔壁的麵店收了，對面的雜貨店也換了三任老闆，但我們還在這裡。修過上萬台車，從通勤的 KYMCO 名流，到爺爺留下的 Vespa GS，每一台車都當作自己的車來修。<br/><br/>
        我們相信美式服務的精神：清楚溝通、透明報價、每個步驟都告訴你。LINE 上即時更新進度，沒有突如其來的修車單。
      </p>
      <p style={{ fontFamily: "var(--f-serif)", fontStyle: "italic", fontSize: 13, lineHeight: 1.8, color: "var(--gray-oil)", marginTop: 14, paddingLeft: 12, borderLeft: "3px solid var(--red)" }}>
        Started in 1985 as a tiny shop on a Tianmu corner. We've fixed over 12,000 bikes — from daily-driver KYMCOs to grandpa's Vespa GS. American-style service: clear communication, transparent quotes, every step explained on LINE.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 20 }}>
        {[["30+","年資 YEARS"],["12K","台 BIKES"],["340","翻修 RESTOS"]].map(([n, l], i) => (
          <div key={i} style={{ border: "1.5px solid var(--ink)", padding: 12, textAlign: "center", background: "var(--cream)" }}>
            <div style={{ fontFamily: "var(--f-display)", fontSize: 32, color: "var(--red)" }}>{n}</div>
            <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", color: "var(--gray-oil)", marginTop: 2 }}>{l}</div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 24, background: "var(--ink)", color: "var(--cream)", padding: 20, position: "relative" }}>
        <div className="t-mono" style={{ color: "var(--brass)", marginBottom: 6 }}>OUR PROMISE · 我們的承諾</div>
        <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 22, lineHeight: 1.4 }}>
          「把每一台車，當成自己的車。」
        </div>
        <div style={{ fontFamily: "var(--f-display)", fontSize: 14, color: "var(--brass)", marginTop: 4 }}>
          TREAT EVERY BIKE AS OUR OWN.
        </div>
      </div>
    </section>
  </div>
);

const PageContact = () => (
  <div data-screen-label="Contact Page">
    <section style={{ padding: "24px 20px", borderBottom: "1.5px solid var(--ink)" }}>
      <div className="t-mono" style={{ color: "var(--red)", marginBottom: 6 }}>CONTACT · 聯絡我們</div>
      <h1 style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 44, margin: 0, lineHeight: 0.9 }}>
        找我們 <br/><span style={{ fontFamily: "var(--f-display)", color: "var(--red)" }}>VISIT US</span>
      </h1>
    </section>
    <section style={{ padding: "20px", display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Map placeholder */}
      <div style={{ border: "1.5px solid var(--ink)", height: 240, background: "var(--paper-warm)", position: "relative", overflow: "hidden" }}>
        <div style={{
          position: "absolute", inset: 0,
          backgroundImage: "linear-gradient(rgba(20,17,14,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(20,17,14,0.1) 1px, transparent 1px)",
          backgroundSize: "20px 20px"
        }} />
        {/* roads */}
        <svg viewBox="0 0 360 240" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          <path d="M-10,80 Q120,100 220,140 T380,200" stroke="var(--ink)" strokeWidth="20" fill="none" opacity="0.15" />
          <path d="M180,-10 L180,250" stroke="var(--ink)" strokeWidth="14" fill="none" opacity="0.15" />
          <path d="M-10,80 Q120,100 220,140 T380,200" stroke="var(--cream)" strokeWidth="3" fill="none" strokeDasharray="6 6" />
        </svg>
        <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -100%)" }}>
          <div style={{
            background: "var(--red)", color: "var(--cream)", padding: "8px 12px",
            border: "1.5px solid var(--ink)", fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 14,
            position: "relative"
          }}>
            好發達車業
            <div style={{ position: "absolute", bottom: -8, left: "50%", transform: "translateX(-50%)", width: 0, height: 0, borderLeft: "8px solid transparent", borderRight: "8px solid transparent", borderTop: "8px solid var(--red)" }} />
          </div>
        </div>
        <div style={{ position: "absolute", bottom: 8, right: 12, fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", color: "var(--gray-oil)" }}>
          25.117°N · 121.532°E
        </div>
      </div>

      <div style={{ border: "1.5px solid var(--ink)", padding: 16, background: "var(--cream)" }}>
        <div className="t-mono" style={{ marginBottom: 6 }}>ADDRESS · 地址</div>
        <div style={{ fontFamily: "var(--f-serif)", fontSize: 16, fontWeight: 700 }}>
          台北市士林區<br/>天母東路 8 巷 99 號
        </div>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--gray-oil)", marginTop: 6 }}>
          NO. 99, LANE 8, TIANMU E. RD.<br/>SHILIN DIST., TAIPEI, TAIWAN
        </div>
      </div>

      <div style={{ border: "1.5px solid var(--ink)", padding: 16, background: "var(--cream)" }}>
        <div className="t-mono" style={{ marginBottom: 6 }}>HOURS · 營業時間</div>
        <div style={{ fontFamily: "var(--f-serif)", fontSize: 14, lineHeight: 1.8 }}>
          週一 ~ 週五 <strong>09:30 — 20:00</strong><br/>
          週六 <strong>09:30 — 17:00</strong><br/>
          週日 <span style={{ color: "var(--red)" }}>公休</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <a href="tel:0228735552" className="btn" style={{ justifyContent: "center" }}>☎ 02-2873-5552</a>
        <button className="btn btn-red" style={{ justifyContent: "center", background: "#06C755", borderColor: "#06C755" }}>LINE @haofada</button>
      </div>
    </section>
  </div>
);

window.PageBooking = PageBooking;
window.PageShop = PageShop;
window.PageAbout = PageAbout;
window.PageContact = PageContact;
