"use client";

import { useEffect, useRef } from "react";
import { wireChest } from "./wire";

/** Holds the server-rendered drawers and puts the live scene behind them once the page has settled. */
export function ChestLive({ children }: { children: React.ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => wireChest(stage.current!, canvas.current!), []);
  return (
    <div ref={stage} className="chest" role="group" aria-label="工具櫃：打開抽屜看各項服務">
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </div>
  );
}
