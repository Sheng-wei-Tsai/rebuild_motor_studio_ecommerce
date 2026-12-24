"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { stockShelves } from "@/lib/stockroom";
import { tick } from "@/lib/tick";

const art = (name: string, w: number, h: number, className?: string) => (
  <Image className={className} src={`/stockroom/${name}.webp`} alt="" width={w} height={h} unoptimized draggable={false} />
);

/** Four shelves, one maker each, four bins on every shelf. Pull a bin and the part in it lands on the counter. */
export function PartsRack() {
  const [open, setOpen] = useState("0-2");
  const [s, p] = open.split("-").map(Number);
  const shelf = stockShelves[s];
  const part = shelf.parts[p];
  return (
    <div className="rack-and-counter">
      <fieldset className="rack">
        <legend className="vh">拉開一格，看裡面的零件</legend>
        {stockShelves.map((maker, i) => (
          <div className="shelf" key={maker.brand} role="group" aria-label={`${maker.brand} ${maker.zh}`}>
            {maker.parts.map((item, k) => {
              const id = `${i}-${k}`;
              return (
                <label className="bin" key={item.partNo} style={{ "--k": k } as CSSProperties} data-open={open === id || undefined}>
                  <input className="vh" type="radio" name="bin" value={id} checked={open === id} aria-label={`${maker.zh} ${item.name} ${item.partNo}`}
                    onChange={() => {
                      setOpen(id);
                      tick(8);
                    }} />
                  <span className="bin-body">
                    {art("bin", 440, 439)}
                    {/* a few of the same in the bin; the middle one comes out */}
                    {art(`part-${item.picture}`, 540, 540, "bin-part bin-part-left")}
                    {art(`part-${item.picture}`, 540, 540, "bin-part bin-part-right")}
                    {art(`part-${item.picture}`, 540, 540, "bin-part bin-part-out")}
                    {art("bin-front", 440, 439, "bin-front")}
                    <span className="bin-card"><b>{item.label}</b><small>{item.partNo}</small></span>
                  </span>
                </label>
              );
            })}
            <span className="shelf-name" aria-hidden="true"><b>{maker.brand}</b> {maker.zh}</span>
          </div>
        ))}
      </fieldset>

      <div className="counter enamel" aria-live="polite">
        <div className="counter-part" key={open}>
          {art(`part-${part.picture}`, 540, 540)}
        </div>
        <div className="counter-text">
          <p className="counter-maker">{shelf.brand} {shelf.zh}</p>
          <h3>{part.name}</h3>
          <p className="counter-number figures">{part.partNo}</p>
          <dl>
            <div><dt>編號</dt><dd>{part.numberIs}</dd></div>
            <div><dt>車型</dt><dd>{part.model}</dd></div>
            <div><dt>出處</dt><dd><a href={part.url} target="_blank" rel="noopener noreferrer">{shelf.source}</a></dd></div>
          </dl>
        </div>
      </div>
    </div>
  );
}
