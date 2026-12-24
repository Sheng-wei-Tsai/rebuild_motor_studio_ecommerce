"use client";

import { useState } from "react";
import { products, shopInfo } from "@/lib/data";

export function ProductGrid() {
  const [cart, setCart] = useState<Record<string, number>>({});
  const cartCount = Object.values(cart).reduce((sum, count) => sum + count, 0);

  return (
    <div className="grid" style={{ gap: "1.25rem" }}>
      <div className="card" aria-live="polite" style={{ padding: "0.85rem 1rem" }}>
        詢價清單：{cartCount} 件。清單只留在此頁，請致電 <a href={shopInfo.telHref}>{shopInfo.phone}</a> 詢價。
      </div>
      <div className="grid grid-4">
        {products.map((product) => (
          <article className="card grid" key={product.id} style={{ padding: "1rem" }}>
            <div className="bike-art" style={{ aspectRatio: "4 / 3" }}>
              <div style={{
                alignItems: "center",
                background: "var(--ink)",
                color: "var(--cream)",
                display: "flex",
                fontFamily: "var(--f-display)",
                height: 88,
                justifyContent: "center",
                textAlign: "center",
                width: 88,
              }}>
                {product.category}
              </div>
            </div>
            <span className="eyebrow">{product.brandCoverage}</span>
            <h2 style={{ fontFamily: "var(--f-serif)", fontSize: "1.1rem", margin: 0 }}>{product.nameCn}</h2>
            <span style={{ color: "var(--gray-oil)", fontFamily: "var(--f-condensed)", letterSpacing: "0.12em" }}>{product.nameEn}</span>
            <div className="price">現場報價</div>
            <button
              className="button"
              type="button"
              onClick={() => setCart((current) => ({ ...current, [product.id]: (current[product.id] ?? 0) + 1 }))}
            >
              加入詢價
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
