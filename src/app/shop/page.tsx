import type { Metadata } from "next";
import { ProductGrid } from "@/components/ProductGrid";

export const metadata: Metadata = {
  title: "零件配件",
  description: "好發達車業零件、油品與復古配件詢價。",
};

export default function ShopPage() {
  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Shop · 商店</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>零件配件</h1>
          <p className="lead">線上只供參考，不收款也不配送。價格、現貨與適用車款請向門市確認。</p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <ProductGrid />
        </div>
      </section>
    </>
  );
}
