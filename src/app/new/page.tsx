import type { Metadata } from "next";
import { NewBikeCard } from "@/components/NewBikeCard";
import { brands, newBikes } from "@/lib/data";

export const metadata: Metadata = {
  title: "新車展示",
  description: "三陽 SYM、光陽 KYMCO、山葉 YAMAHA 車款一覽。規格請看原廠頁面，售價與供車請洽好發達車業。",
};

const TYPE_OPTIONS = [
  { value: "ALL", label: "全部" },
  { value: "scooter", label: "速克達" },
  { value: "sport", label: "Sport 全跑" },
  { value: "adv", label: "ADV 越野" },
  { value: "touring", label: "旅跑 Maxi" },
  { value: "naked", label: "街跑 Naked" },
  { value: "classic", label: "經典復古" },
  { value: "electric", label: "電動 EV" },
];

type PageProps = { searchParams: Promise<{ brand?: string; type?: string }> };

export default async function NewBikesPage({ searchParams }: PageProps) {
  const { brand: brandFilter = "ALL", type: typeFilter = "ALL" } = await searchParams;

  const activeBrandNames = new Set(newBikes.map((b) => b.brand));

  const filtered = newBikes.filter((bike) => {
    const brandOk = brandFilter === "ALL" || bike.brand === brandFilter;
    const typeOk = typeFilter === "ALL" || bike.type === typeFilter;
    return brandOk && typeOk;
  });


  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">New Models · 最新車款</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>
            新車展示
          </h1>
          <p className="lead">
            三陽、光陽、山葉共 {newBikes.length} 款機車與速克達。<br />
            點「探索車款」前往原廠規格頁面，或直接聯絡好發達詢問。
          </p>
          <p className="card" style={{ padding: "0.75rem 1rem", marginTop: "0.5rem", fontSize: "0.85rem", color: "var(--gray-oil)" }}>
            圖片僅供參考。車色、配備、售價與供車狀況，以原廠公告及門市說明為準。
          </p>
        </div>
      </section>

      {/* Stats strip */}
      <section style={{ background: "var(--paper-warm)" }}>
        <div className="container" style={{ display: "flex", gap: "2rem", padding: "1rem 0", flexWrap: "wrap" }}>
          <span style={{ fontFamily: "var(--f-mono)", fontSize: "0.8rem" }}>
            <strong style={{ fontSize: "1.6rem", fontFamily: "var(--f-display)" }}>{newBikes.length}</strong> 款車型
          </span>
          <span style={{ fontFamily: "var(--f-mono)", fontSize: "0.8rem" }}>
            <strong style={{ fontSize: "1.6rem", fontFamily: "var(--f-display)" }}>{activeBrandNames.size}</strong> 大品牌
          </span>
        </div>
      </section>

      {/* Brand filter */}
      <section className="section" style={{ paddingBottom: "0" }}>
        <div className="container">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
            <span style={{ fontFamily: "var(--f-mono)", fontSize: "0.75rem", color: "var(--gray-oil)", alignSelf: "center" }}>品牌</span>
            {[{ id: "ALL", name: "ALL" }, ...brands.filter((b) => activeBrandNames.has(b.name))].map((b) => {
              const active = brandFilter === b.name || (b.name === "ALL" && brandFilter === "ALL");
              return (
                <a
                  key={b.id}
                  href={`/new?brand=${b.name}&type=${typeFilter}`}
                  className="chip"
                  style={{
                    background: active ? "var(--ink)" : undefined,
                    color: active ? "var(--paper)" : undefined,
                    textDecoration: "none",
                  }}
                >
                  {b.name}
                </a>
              );
            })}
          </div>

          {/* Type filter */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <span style={{ fontFamily: "var(--f-mono)", fontSize: "0.75rem", color: "var(--gray-oil)", alignSelf: "center" }}>車型</span>
            {TYPE_OPTIONS.map((t) => {
              const active = typeFilter === t.value || (t.value === "ALL" && typeFilter === "ALL");
              return (
                <a
                  key={t.value}
                  href={`/new?brand=${brandFilter}&type=${t.value}`}
                  className="chip"
                  style={{
                    background: active ? "var(--red)" : undefined,
                    color: active ? "var(--paper)" : undefined,
                    textDecoration: "none",
                  }}
                >
                  {t.label}
                </a>
              );
            })}
          </div>
        </div>
      </section>

      {/* Results count */}
      <div className="container" style={{ paddingTop: "1rem", fontFamily: "var(--f-mono)", fontSize: "0.78rem", color: "var(--gray-oil)" }}>
        顯示 {filtered.length} / {newBikes.length} 款車型
      </div>

      {/* Grid */}
      <section className="section">
        <div className="container grid grid-3">
          {filtered.length > 0
            ? filtered.map((bike) => <NewBikeCard key={bike.id} bike={bike} />)
            : (
              <p style={{ gridColumn: "1 / -1", color: "var(--gray-oil)", fontFamily: "var(--f-mono)" }}>
                沒有符合條件的車款，請調整篩選條件。
              </p>
            )}
        </div>
      </section>

      {/* CTA bottom */}
      <section className="section" style={{ background: "var(--paper-warm)" }}>
        <div className="container" style={{ textAlign: "center" }}>
          <div className="eyebrow">好發達車業 · 天母</div>
          <h2 className="display" style={{ fontSize: "clamp(2rem, 4vw, 3rem)", margin: "0.5rem 0" }}>
            有問題？直接問店家
          </h2>
          <p style={{ color: "var(--gray-oil)", marginBottom: "1.5rem" }}>
            新車保養、舊車換新、哪款合適？歡迎來電或到店詢問。
          </p>
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
            <a href="/contact" className="button button-red">聯絡店家</a>
            <a href="/booking" className="button button-ghost">預約保養</a>
          </div>
        </div>
      </section>
    </>
  );
}
