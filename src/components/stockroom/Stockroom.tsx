import { ShopPhoto } from "@/components/Photos";
import { shopInfo } from "@/lib/data";
import { shopPhotos } from "@/lib/photos";
import { stockShelves } from "@/lib/stockroom";
import { PartsRack } from "./PartsRack";
import { TyreRack } from "./TyreRack";
import "./stockroom.css";

/** The shop's own shelves as a photo, and the same shelves drawn so that the visitor can open them. */
export function Stockroom() {
  return (
    <section className="wall stockroom" aria-labelledby="stockroom">
      <div className="container">
        <div className="stock-head">
          <div>
            <h2 id="stockroom"><span className="phrase">堅持使用原廠零件，</span><span className="phrase">讓車保持原汁原味</span></h2>
            <p>照片是店裡的材料架：輪胎、機油，還有一格一格貼著標籤的小零件。</p>
          </div>
          <figure className="photo">
            <ShopPhoto photo={shopPhotos.shelves} sizes="(max-width:899px) 100vw, 640px" />
          </figure>
        </div>

        <PartsRack />
        <details className="stock-list">
          <summary>這一架的零件與出處</summary>
          <div className="stock-table" role="region" aria-label="零件與出處" tabIndex={0}>
            <table>
              <thead><tr><th scope="col">廠牌</th><th scope="col">零件</th><th scope="col">料號或型號</th><th scope="col">適用車型</th><th scope="col">出處</th></tr></thead>
              <tbody>
                {stockShelves.flatMap((s) => s.parts.map((p) => (
                  <tr key={s.brand + p.partNo}>
                    <td>{s.brand} {s.zh}</td><td>{p.name}</td><td>{p.partNo}</td><td>{p.model}</td>
                    <td><a href={p.url} target="_blank" rel="noopener noreferrer">{s.source}</a></td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </details>

        <TyreRack />
        <p className="fine">
          層架、零件和輪胎是示意圖，不是實品照片，大小沒有照比例，也不代表現貨。料號和型號抄自各車廠公開的資料，實際用哪一個以車身號碼查到的為準。胎紋參考各家產品圖繪製，輪胎標籤照實物照片重畫，看不清的小字用線條代替。商標屬於各原廠。
        </p>
        <p className="button-row stock-call"><a className="button button-call" href={shopInfo.telHref}>來電問零件</a></p>
      </div>
    </section>
  );
}
