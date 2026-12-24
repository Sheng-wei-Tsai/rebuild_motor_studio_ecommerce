"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { Case } from "@/lib/cases-data";
import { casePhoto } from "@/lib/photos";
import { tick } from "@/lib/tick";

const TEETH = 34;

/** A long job, one photo per click of the ratchet. The slider lies over the wheel; arrow keys work too. */
export function JobRatchet({ c }: { c: Case }) {
  const steps = c.steps!;
  const [at, setAt] = useState(3);
  const swipe = useRef<number | null>(null);
  const n = c.images.length;
  const go = (to: number) => {
    const next = Math.max(0, Math.min(n - 1, to));
    if (next !== at) tick(9);
    setAt(next);
  };
  const photo = casePhoto(c.images[at], steps[at]);

  return (
    <div className="ratchet">
      <div className="ratchet-photo"
        onPointerDown={(e) => (swipe.current = e.clientX)}
        onPointerUp={(e) => {
          const by = e.clientX - (swipe.current ?? e.clientX);
          swipe.current = null;
          if (Math.abs(by) > 40) go(at + (by < 0 ? 1 : -1));
        }}>
        {/* the neighbours are fetched too, so a click never waits for a photo */}
        {c.images.map((src, i) => Math.abs(i - at) <= 1 && (
          <Image key={src} src={src} alt={i === at ? photo.alt : ""} aria-hidden={i !== at} data-on={i === at}
            width={casePhoto(src, "").width} height={casePhoto(src, "").height} sizes="(max-width:899px) 100vw, 800px" loading="eager" draggable={false} />
        ))}
      </div>
      <div className="ratchet-side">
        <p className="ratchet-step" aria-live="polite"><span className="figures">{at + 1}<small>／{n}</small></span>{steps[at]}</p>
        <div className="ratchet-controls">
          <button className="button button-plain" type="button" disabled={at === 0} onClick={() => go(at - 1)}>上一步</button>
          <div className="ratchet-wheel">
            <svg viewBox="-110 -110 220 220" aria-hidden="true">
              <g style={{ transform: `rotate(${(at * 360) / TEETH}deg)` }}>
                <path d={gear} />
                <circle r="62" />
                <rect x="-20" y="-20" width="40" height="40" rx="3" />
              </g>
              <path className="pawl" d="M-9 -110h18l-3 18-6 9-6-9z" />
            </svg>
            <input type="range" min={0} max={n - 1} value={at} onChange={(e) => go(+e.target.value)} aria-label="施工步驟" aria-valuetext={`第 ${at + 1} 張，${steps[at]}`} />
          </div>
          <button className="button" type="button" disabled={at === n - 1} onClick={() => go(at + 1)}>下一步</button>
        </div>
      </div>
    </div>
  );
}

/** Ratchet teeth: steep on one side, sloped on the other. */
const gear = Array.from({ length: TEETH }, (_, i) => {
  const p = (r: number, k: number) => {
    const a = ((i + k) / TEETH) * 2 * Math.PI - Math.PI / 2;
    return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  };
  return `${i ? "L" : "M"}${p(83, 0)}L${p(94, 0.08)}L${p(83, 1)}`;
}).join("") + "Z";
