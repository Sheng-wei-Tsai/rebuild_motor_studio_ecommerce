import Image from "next/image";
import Link from "next/link";
import { BenchCan, BenchRow } from "@/components/walk/BenchRow";
import { cases } from "@/lib/cases-data";
import { Spray } from "./Spray";
import "./carburetor.css";

const job = cases.find((c) => c.id === "carburetor-maintenance")!;

// Names as Würth publishes them (sources in scripts/wurth/README.md), left to right as they stand in the picture.
const cans = [
  ["HHS 2000", "黏性潤滑劑", "拉桿、鉸鏈與拉線"],
  ["Brake Cleaner", "煞車清潔劑", "碟盤上的油漬與煞車粉塵"],
  ["Carburettor Cleaner", "化油器清潔劑", "化油器與節氣門的積垢"],
  ["Rost Off Plus", "特級除鏽劑", "鏽住、轉不動的螺絲"],
  ["HHS Lube", "黏性潤滑劑", "鏈條與齒輪"],
];

/** The five-year-old carburettor, sprayed clean by the visitor. The can is the middle one of the row on the hero's bench. */
export function CarburetorBay() {
  return (
    <>
      <section className="wall wash walk-next" aria-labelledby="carburetor">
        {/* the last frame of the hero: the bench sinks away and its middle can comes along */}
        <div className="walk-first" aria-hidden="true"><BenchRow taken /><BenchCan /></div>
        <div className="wash-scene">
          <div className="wash-text">
            <h2 id="carburetor"><span className="phrase">閒置五年的</span><span className="phrase">化油器</span></h2>
            <p>浮筒室積滿油垢，油道也堵住了。</p>
            <p className="wash-hint"><span className="wash-mouse">按住滑鼠噴，邊噴邊移動。</span><span className="wash-touch">手指按住再移動，噴掉油垢。</span></p>
          </div>
          <Spray before={`/cases/${job.id}/bowl-before.webp`} after={`/cases/${job.id}/bowl-after.webp`} width={550} height={538} />
        </div>
      </section>
      <section className="steel wash-facts" aria-label="這台車與清潔用品">
        <div className="container">
          <div className="wash-job">
            <h3>這顆化油器後來怎麼修</h3>
            <p>完整拆解，超音波清洗，更換油嘴與浮筒針，重新調整混合比，恢復正常怠速。</p>
            <p><Link className="text-link" href={`/cases?work=${job.id}`}>看這台車的 {job.images.length} 張照片</Link></p>
            <p className="fine">清洗前後兩張都是本店的施工照片，只轉正角度並去除背景。噴罐是示意圖，用來介紹店裡用的 Würth 福士產品，不代表這台車當時用的就是這一罐。</p>
          </div>
          <figure className="wash-shelf">
            <Image src="/wurth/row.webp" alt="五罐福士噴劑排成一列" width={1650} height={870} sizes="(max-width: 899px) 94vw, 720px" />
            <figcaption>
              <ul>{cans.map(([name, zh, use]) => <li key={name}><b lang="en">{name}</b><i>{zh}</i><span>{use}</span></li>)}</ul>
            </figcaption>
          </figure>
        </div>
      </section>
    </>
  );
}
