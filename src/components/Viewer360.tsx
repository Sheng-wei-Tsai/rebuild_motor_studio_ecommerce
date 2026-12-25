"use client";

import { useRef, useState } from "react";

const PX_PER_FRAME = 28;

/** Drag sideways to turn the bike. Vertical swipes still scroll the page. */
export function Viewer360({ frames, alt, first, en }: { en?: boolean; frames: string[]; alt: string; first?: boolean }) {
  const n = frames.length;
  const [idx, setIdx] = useState(0);
  const drag = useRef<{ x: number; idx: number } | null>(null);
  const loaded = useRef(false);

  // Frames load when someone reaches for the bike, not for every bike on the page.
  const preload = () => {
    if (loaded.current) return;
    loaded.current = true;
    frames.forEach((src) => { new Image().src = src; });
  };
  const turn = (step: number) => setIdx((i) => (i + step + n) % n);

  return (
    <div className="viewer360" tabIndex={0} role="group" aria-label={en ? `${alt}, drag or use arrow keys to rotate` : `${alt}，可左右拖曳或按左右鍵轉動`}
      onPointerEnter={preload} onFocus={preload}
      onPointerDown={(e) => { preload(); drag.current = { x: e.clientX, idx }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        const from = drag.current;
        if (from) setIdx((((from.idx + Math.round((from.x - e.clientX) / PX_PER_FRAME)) % n) + n) % n);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(e) => { preload(); if (e.key === "ArrowLeft") turn(-1); if (e.key === "ArrowRight") turn(1); }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frames[idx]} alt={alt} draggable={false} loading={first ? "eager" : "lazy"} />
      <span aria-hidden="true">{en?"Drag to rotate":"拖曳轉動"}</span>
    </div>
  );
}
