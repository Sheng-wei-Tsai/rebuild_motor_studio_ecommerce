import type { Metadata } from "next";
import { ShopPhoto } from "@/components/Photos";
import { ProductGrid } from "@/components/ProductGrid";
import { shopPhotos } from "@/lib/photos";
import "./shop.css";

export const metadata: Metadata = {
  title: "零件配件",
  description: "好發達車業零件、油品與復古配件詢價。",
};

export default function ShopPage() {
  return (
    <div className="container shop">
      <div className="page-head">
        <h1>零件配件</h1>
        <p>線上只供參考，不收款也不配送。價格、現貨與適用車款請向門市確認。</p>
      </div>
      <ProductGrid />
      <figure className="photo">
        <ShopPhoto photo={shopPhotos.shelves} sizes="(max-width:899px) 100vw, 620px" loading="eager" />
        <figcaption>店裡的零件架。清單上沒有的，也可以打電話問。</figcaption>
      </figure>
    </div>
  );
}
