"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { tyreBays, tyreConditions } from "@/lib/stockroom";
import { tick } from "@/lib/tick";

/** Three brands, two kinds of tyre. The whole comparison is always on the page; picking a line shows it on the rubber. */
export function TyreRack() {
  const [now, setNow] = useState<string | null>(null);
  return (
    <div className="tyres" data-now={now ?? undefined}>
      <div className="tyres-head">
        <h3>輪胎：半熱熔和全熱熔差在哪</h3>
        <p>「熱熔」說的是膠料，「光頭」說的是胎紋，兩件事要分開看。賽道用的光頭胎不能騎上一般道路。</p>
      </div>
      <div className="tyre-bays">
        {tyreBays.map((bay) => (
          <div className={`tyre-bay tyre-bay-${bay.id}`} key={bay.id}>
            <div className="bay-shelf">
              {bay.tyres.map((t, i) => (
                <span className="tyre" key={t.id} style={{ "--k": i, "--tyre": `url(/stockroom/tyre-${t.id}.webp)` } as CSSProperties}>
                  <Image src={`/stockroom/tyre-${t.id}.webp`} alt="" width={494} height={1026} unoptimized draggable={false} />
                </span>
              ))}
              <h4>{bay.title}</h4>
            </div>
            <ul>
              {bay.tyres.map((t) => (
                <li key={t.id}>{t.brand.split(" ").map((w) => <span key={w}>{w}&nbsp;</span>)}<a href={t.url} target="_blank" rel="noopener noreferrer">{t.name}</a>{t.kind}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="tyre-hint">按一種情況，架上的輪胎會跟著變。</p>
      <div className="tyre-lines">
        {tyreConditions.map((c) => (
          <section key={c.id} data-on={now === c.id || undefined}>
            <h4><button type="button" aria-pressed={now === c.id} onClick={() => {
              setNow(now === c.id ? null : c.id);
              tick(8);
            }}>{c.name}</button></h4>
            <p><b>半熱熔、街道性能胎</b>{c.grooved}</p>
            <p><b>全熱熔、賽道光頭胎</b>{c.track}</p>
            <small>參考 {c.sources.map(([name, url], i) => <span key={url}>{i > 0 && "、"}<a href={url} target="_blank" rel="noopener noreferrer">{name}</a></span>)}</small>
          </section>
        ))}
      </div>
      <p className="tyre-stock">尺寸與現貨請洽門市。</p>
    </div>
  );
}
