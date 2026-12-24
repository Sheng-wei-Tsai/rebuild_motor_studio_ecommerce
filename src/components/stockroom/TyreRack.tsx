"use client";

import Image from "next/image";
import { useRef, useState, type CSSProperties } from "react";
import { labelSources, readLabel, tyreBays, tyreConditions, tyres, type Source } from "@/lib/stockroom";
import { tick } from "@/lib/tick";
import { FactoryTyres } from "./FactoryTyres";

/** A strip of frames per tyre (scripts/stockroom/build.py): 0 is the side wall, the last one the paper label. */
const LAST = 17;
const strips = new Map<string, Promise<boolean>>();
const load = (src: string) => {
  const image = new window.Image();
  image.src = src;
  return image.decode().then(() => true, () => false);
};
const strip = (id: string) => {
  if (!strips.has(id)) strips.set(id, Promise.all([load(`/stockroom/turn-${id}.webp`), load(`/stockroom/label-${id}.webp`)]).then((ok) => ok.every(Boolean)));
  return strips.get(id)!;
};

export function Sources({ list }: { list: readonly Source[] }) {
  return list.map(([name, url], i) => <span key={url}>{i > 0 && "、"}<a href={url} target="_blank" rel="noopener noreferrer">{name}</a></span>);
}

/** Choose a tyre: it turns from its side wall to its paper label, and the label is read out part by part beside it. */
export function TyreRack() {
  const [id, setId] = useState(tyres[0].id);
  const [shown, setShown] = useState(tyres[0].id);
  const [frame, setFrame] = useState(LAST);
  const [turning, setTurning] = useState(false);
  const run = useRef(0);
  const tyre = tyres.find((t) => t.id === id)!;

  async function choose(next: string) {
    const mine = ++run.current;
    tick(8);
    setId(next);
    const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
    // on a slow line the label comes first and the turn is left out
    const ready = await Promise.race([strip(next), new Promise<boolean>((r) => setTimeout(r, 900, false))]);
    if (mine !== run.current) return;
    setShown(next);
    if (calm || !ready) return setFrame(LAST);
    setTurning(true);
    setFrame(0);
    let start = 0;
    const step = (now: number) => {
      if (mine !== run.current) return;
      start ||= now;
      const at = Math.min(LAST, Math.floor((now - start) / 55));
      setFrame(at);
      if (at < LAST) requestAnimationFrame(step);
      else setTurning(false);
    };
    requestAnimationFrame(step);
  }

  return (
    <div className="tyres">
      <div className="tyres-head">
        <h3>新胎先看標籤</h3>
        <p>新胎的胎面貼著一張紙標籤，廠牌、胎名和尺寸都在上面。選一條胎，它會轉過來讓你看。</p>
      </div>

      <fieldset className="tyre-pick">
        <legend className="vh">選一條輪胎</legend>
        {tyreBays.map((bay) => (
          <div className="tyre-bay" key={bay.id}>
            <div className="bay-shelf">
              {bay.tyres.map((t, i) => (
                <label className="tyre" key={t.id} style={{ "--k": i } as CSSProperties} data-on={t.id === id || undefined} onPointerEnter={() => strip(t.id)}>
                  <input
                    className="vh" type="radio" name="tyre" value={t.id} checked={t.id === id} aria-label={`${t.brand} ${t.name}`}
                    onChange={() => choose(t.id)}
                  />
                  <Image src={`/stockroom/tyre-${t.id}.webp`} alt="" width={494} height={1026} unoptimized draggable={false} />
                </label>
              ))}
              <h4>{bay.title}</h4>
            </div>
            <ul aria-hidden="true">
              {bay.tyres.map((t) => <li key={t.id} data-on={t.id === id || undefined} onClick={() => choose(t.id)}><b>{t.name}</b>{t.brand.split(" ").map((w) => <span key={w}>{w}&nbsp;</span>)}</li>)}
            </ul>
          </div>
        ))}
      </fieldset>

      <div className="tyre-bench">
        <div className="tyre-stage">
          <div className="tyre-view">
            {/* the strip is only fetched once someone reaches for it */}
            {frame < LAST && <div className="tyre-turn" style={{ backgroundImage: `url(/stockroom/turn-${shown}.webp)`, backgroundPositionX: `${(frame / LAST) * 100}%` }} />}
            {frame === 0 && !turning && <Image src={`/stockroom/side-${shown}.webp`} alt="" width={1280} height={1480} unoptimized draggable={false} />}
            <Image
              className={frame < LAST ? "tyre-away" : undefined} src={`/stockroom/label-${shown}.webp`} width={1280} height={1480} unoptimized draggable={false}
              alt={`${tyres.find((t) => t.id === shown)!.name} 胎面上的紙標籤`}
            />
          </div>
          <label className="tyre-dial">
            <span>胎側</span>
            <input
              type="range" min={0} max={LAST} value={frame} aria-label="轉動輪胎" aria-valuetext={frame === LAST ? "看標籤" : frame === 0 ? "看胎側" : "轉動中"}
              onPointerEnter={() => strip(id)} onFocus={() => strip(id)}
              onChange={(e) => {
                run.current++;
                setTurning(false);
                strip(id);
                setShown(id);
                setFrame(Number(e.target.value));
              }}
            />
            <span>標籤</span>
          </label>
        </div>
        <div className="tyre-read">
          <div aria-live="polite">
          <p className="tyre-brand">{tyre.brand}</p>
          <h4>{tyre.name}</h4>
          <p>{tyre.kind}</p>
          <p className="tyre-size figures">{tyre.size}</p>
          <dl>
            {readLabel(tyre).map((p) => <div key={p.mark + p.says}><dt className="figures">{p.mark}</dt><dd>{p.says}</dd></div>)}
          </dl>
          {tyre.drawnAfter && <p className="tyre-note">{tyre.drawnAfter}</p>}
          {tyre.sources.length > 0 && <small>這條胎的資料：<Sources list={tyre.sources} /></small>}
          </div>
          <p className="tyre-arrow">
            胎側如果有箭頭，標的是旋轉方向。裝胎時箭頭要順著輪子前進的方向，前輪看前輪的箭頭，後輪看後輪的。
            <small>怎麼讀標籤，參考 <Sources list={labelSources} /></small>
          </p>
        </div>
      </div>
      <FactoryTyres />

      <div className="tyre-lines">
        <h3>街道胎和賽道胎差在哪</h3>
        <p>「熱熔」說的是膠料，「光頭」說的是胎紋，兩件事要分開看。賽道用的光頭胎不能騎上一般道路。MA-R1 能不能裝在你的車上路，請先問門市。</p>
        {tyreConditions.map((c) => (
          <section key={c.id}>
            <h4>{c.name}</h4>
            <p><b>半熱熔、街道性能胎</b>{c.street}</p>
            <p><b>全熱熔、賽道光頭胎</b>{c.track}</p>
            <small>參考 <Sources list={c.sources} /></small>
          </section>
        ))}
      </div>
      <details className="stock-list">
        <summary>架上九款輪胎的標籤尺寸與出處</summary>
        <div className="stock-table" role="region" aria-label="輪胎標籤尺寸與出處" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">廠牌</th><th scope="col">胎名</th><th scope="col">種類</th><th scope="col">標籤上的尺寸</th><th scope="col">出處</th></tr></thead>
            <tbody>
              {tyres.map((t) => <tr key={t.id}><td>{t.brand}</td><td>{t.name}</td><td>{t.kind}</td><td>{t.size}</td><td>{t.sources.length ? <Sources list={t.sources} /> : "原廠標籤"}</td></tr>)}
            </tbody>
          </table>
        </div>
      </details>
      <p className="tyre-stock">前兩格的六款胎店裡都有賣。尺寸與現貨請洽門市。</p>
    </div>
  );
}
