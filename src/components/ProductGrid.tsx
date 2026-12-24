"use client";

import { useState } from "react";
import { products, shopInfo } from "@/lib/data";

const categories = [...new Set(products.map((p) => p.category))];

/** Parts to ask about on the phone. Ticks stay in this page; nothing is ordered or sent. */
export function ProductGrid() {
  const [picked, setPicked] = useState<string[]>([]);
  const names = products.filter((p) => picked.includes(p.id)).map((p) => p.nameCn);

  return (
    <div className="parts pad enamel">
      {categories.map((category) => (
        <fieldset key={category}>
          <legend>{category}</legend>
          {products.filter((p) => p.category === category).map((p) => (
            <label key={p.id}>
              <input className="tick" type="checkbox" checked={picked.includes(p.id)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((id) => id !== p.id))} />
              <span>{p.nameCn}</span>
              <small>{p.brandCoverage === "ALL" ? "" : `${p.brandCoverage} 適用，`}現場報價</small>
            </label>
          ))}
        </fieldset>
      ))}
      <div className="parts-ask">
        <p aria-live="polite">{names.length ? <>電話裡要問的：<strong>{names.join("、")}</strong></> : "勾選想問的項目，打電話時照著問就好。清單只留在這一頁。"}</p>
        <a className="button button-call" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>
      </div>
    </div>
  );
}
