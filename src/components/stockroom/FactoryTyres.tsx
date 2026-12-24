"use client";

import Image from "next/image";
import { useState } from "react";
import { drawnFor, fitments } from "@/lib/stockroom";
import { tick } from "@/lib/tick";

const nameOf = (b: { model: string; code?: string }) => (b.code ? `${b.model}（${b.code}）` : b.model);

/** What each bike left its factory on, as its owner's manual prints it. The tyre maker shows only where the manual names one. */
export function FactoryTyres() {
  const [brand, setBrand] = useState("YAMAHA");
  const [at, setAt] = useState(0);
  const maker = fitments.find((f) => f.brand === brand)!;
  const bike = maker.bikes[at];
  const drawn = drawnFor(bike);
  return (
    <div className="factory enamel">
      <div className="factory-head">
        <h3>原廠輪胎：照出廠的樣子換回去</h3>
        <p>想讓車保持出廠的樣子，就照原廠尺寸換。半熱熔和全熱熔是改裝升級的選擇，看你怎麼騎。</p>
      </div>
      <div className="factory-choose">
        <fieldset>
          <legend>車廠</legend>
          {fitments.map((f) => (
            <label key={f.brand}>
              <input type="radio" name="factory" value={f.brand} checked={f.brand === brand} onChange={() => {
                tick(8);
                setBrand(f.brand);
                setAt(0);
              }} />
              <span>{f.zh}</span>
            </label>
          ))}
        </fieldset>
        <label className="factory-model">
          <span>車型</span>
          <select value={at} onChange={(e) => setAt(Number(e.target.value))}>
            {maker.bikes.map((b, i) => <option key={b.url + b.model} value={i}>{nameOf(b)}</option>)}
          </select>
        </label>
      </div>
      <div className="factory-answer" aria-live="polite">
        <dl className="figures">
          <div><dt>前輪</dt><dd>{bike.front}</dd></div>
          <div><dt>後輪</dt><dd>{bike.rear}</dd></div>
        </dl>
        <p>
          {bike.tyre ? <>手冊寫明的輪胎：<b>{bike.tyre}</b>{brand === "YAMAHA" && "。山葉手冊註明，只有列出的輪胎經過原廠認可。"}</> : "手冊只寫尺寸，沒有寫輪胎廠牌，請洽門市。"}
          <a href={bike.url} target="_blank" rel="noopener noreferrer">看{maker.zh} {bike.model} 手冊這一頁</a>
        </p>
      </div>
      {drawn && (
        <figure className="factory-label">
          <Image src={`/stockroom/label-${drawn.id}.webp`} alt={`${drawn.brand} ${drawn.name} 胎面上的紙標籤`} width={1280} height={1480} unoptimized loading="lazy" />
        </figure>
      )}
      <details className="stock-list">
        <summary>查得到手冊的車型與原廠尺寸</summary>
        <div className="stock-table" role="region" aria-label="查得到手冊的車型與原廠尺寸" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">車廠</th><th scope="col">車型</th><th scope="col">前輪</th><th scope="col">後輪</th><th scope="col">手冊寫明的輪胎</th></tr></thead>
            <tbody>
              {fitments.flatMap((f) => f.bikes.map((b) => (
                <tr key={b.url + b.model}>
                  <td>{f.zh}</td><td><a href={b.url} target="_blank" rel="noopener noreferrer">{nameOf(b)}</a></td><td>{b.front}</td><td>{b.rear}</td><td>{b.tyre ?? "沒有寫"}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
