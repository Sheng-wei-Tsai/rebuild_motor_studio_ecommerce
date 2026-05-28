"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useInView, useMotionValue, useMotionValueEvent } from "framer-motion";
import { useReducedMotionFallback } from "./useReducedMotionFallback";

type YearCounterProps = {
  to: number;
  durationSec?: number;
  suffix?: string;
};

export function YearCounter({ to, durationSec = 1.8, suffix = "" }: YearCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-15% 0px" });
  const reduce = useReducedMotionFallback();
  const mv = useMotionValue(0);
  const [display, setDisplay] = useState(0);

  useMotionValueEvent(mv, "change", (v) => setDisplay(Math.floor(v)));

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      mv.set(to);
      return;
    }
    const controls = animate(mv, to, { duration: durationSec, ease: "easeOut" });
    return () => controls.stop();
  }, [inView, reduce, mv, to, durationSec]);

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  );
}
