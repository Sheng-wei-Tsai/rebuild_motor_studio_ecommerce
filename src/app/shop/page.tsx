import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import { LetteredHeading } from "@/components/Lettering";
import { ShopPhoto } from "@/components/Photos";
import { ProductGrid } from "@/components/ProductGrid";
import { shopPhotos } from "@/lib/photos";
import "./shop.css";

export const metadata: Metadata = {
  alternates: paired("/shop"),
  title: "零件配件",
  description: "好發達車業零件、油品與復古配件詢價。",
};

export default function ShopPage() {
  return (
    <div className="lacquer shop">
      <figure className="shop-shelf">
        <ShopPhoto photo={shopPhotos.shelves} sizes="(max-width:1100px) 100vw, 1100px" loading="eager" />
      </figure>
      <div className="container">
        <header>
          <LetteredHeading id="shop" text="零件配件" />
          <p>線上只供參考，不收款也不配送。價格、現貨與適用車款請向門市確認。清單上沒有的，也可以來電詢問。</p>
        </header>
        <ProductGrid />
      </div>
    </div>
  );
}
