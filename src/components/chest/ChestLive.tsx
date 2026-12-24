"use client";

import { useEffect, useRef } from "react";
import { wireChest } from "./wire";

/** Holds the server-rendered drawers and puts the live scene behind them once the page has settled. */
export function ChestLive({ children }: { children: React.ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => wireChest(stage.current!, canvas.current!), []);
  // Keyboard focus ends the zoom (walk.css) after the browser has already chosen where to scroll. Look again once it is still.
  useEffect(() => {
    const el = stage.current!;
    let timer = 0;
    const reveal = () => {
      const on = document.activeElement;
      if (!on || !el.contains(on) || !on.matches(":focus-visible")) return;
      const { top, bottom } = on.getBoundingClientRect();
      const bar = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      if (top < bar || bottom > innerHeight) scrollBy({ top: (top + bottom - bar - innerHeight) / 2, behavior: "instant" });
    };
    const focus = () => {
      clearTimeout(timer);
      timer = window.setTimeout(reveal, 60);
    };
    el.addEventListener("focusin", focus);
    return () => {
      clearTimeout(timer);
      el.removeEventListener("focusin", focus);
    };
  }, []);
  return (
    <div ref={stage} className="chest" role="group" aria-label="工具櫃：打開抽屜看各項服務">
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </div>
  );
}
