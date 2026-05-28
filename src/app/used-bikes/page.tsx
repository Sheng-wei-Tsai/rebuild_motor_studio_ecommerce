import type { Metadata } from "next";
import { BikeCard } from "@/components/BikeCard";
import { brands, usedBikes } from "@/lib/data";

export const metadata: Metadata = {
  title: "二手好車",
  description: "好發達車業二手機車庫存與看車預約。",
};

export default function UsedBikesPage() {
  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Used Bikes · 二手車</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>二手好車</h1>
          <p className="lead">目前列表為 prototype inventory。上線前請替換為真實庫存、照片、里程與售價。</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <span className="chip">全部 {usedBikes.length}</span>
            {brands.map((brand) => <span className="chip" key={brand.id}>{brand.name}</span>)}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container grid grid-3">
          {usedBikes.map((bike) => <BikeCard key={bike.id} bike={bike} />)}
        </div>
      </section>
    </>
  );
}
