"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { tick } from "@/lib/tick";

/** Half the width across the flats of the socket's hexagon, in the drawing's own units (scripts/chest/macro.py). */
const FLAT = 62;
const rad = Math.PI / 180;

/**
 * A bolt head in a socket. The slider only changes the bolt's size; how far it can turn before it
 * touches, and where it touches, follows from the geometry.
 */
export function FitInstrument() {
  const [value, setValue] = useState(12);
  const size = 0.9 + (value / 100) * 0.095;
  const radius = (FLAT * size) / Math.cos(30 * rad);
  const slack = 30 - Math.acos(Math.min(1, FLAT / radius)) / rad;
  const corner = radius * Math.sin((30 - slack) * rad);
  const fits = value >= 90;
  // six points of contact grow into six whole faces
  const length = fits ? corner * 2 : 5 + (value / 90) ** 3 * 26;

  return (
    <figure className="instrument">
      <div className="instrument-stage fit">
        <Image src="/tools/socket.webp" alt="" width={760} height={760} sizes="380px" />
        <Image className="fit-bolt" src="/tools/bolt.webp" alt="" width={580} height={580} sizes="290px"
          style={{ transform: `translate(-50%,-50%) rotate(${slack}deg) scale(${size})` }} />
        <svg viewBox="-105 -105 210 210" aria-hidden="true">
          {[0, 60, 120, 180, 240, 300].map((turn) => (
            <line key={turn} transform={`rotate(${turn})`} x1={-corner - 1} x2={-corner + length} y1={-FLAT - 0.5} y2={-FLAT - 0.5}
              strokeWidth={fits ? 3.2 : 7 - (value / 90) * 3} />
          ))}
        </svg>
        <input type="range" min={0} max={100} value={value} aria-label="螺絲頭與套筒的吻合程度"
          aria-valuetext={fits ? "尺寸吻合，六個面受力" : "尺寸不合，六個角受力"}
          onChange={(e) => {
            const next = +e.target.value;
            if (next >= 90 !== fits) tick(fits ? 6 : 14);
            setValue(next);
          }} />
      </div>
      <div className="instrument-track" style={{ "--v": value / 100 } as CSSProperties} aria-hidden="true"><span>尺寸不合</span><span>尺寸吻合</span></div>
      <figcaption>
        <strong>{fits ? "六個面一起受力" : "只有六個角受力"}</strong>
        {fits ? "力量分散在整個面上，拆裝都不傷螺絲頭。" : "紅色是受力的位置。力量集中在角上，螺絲頭很快就會磨圓。"}
      </figcaption>
    </figure>
  );
}

const SET = 60;
const OVER = 72;
const states = {
  loose: ["還沒鎖緊", "行駛的震動會讓螺絲慢慢鬆開。"],
  right: ["到了設定的扭力", "扳手「喀」一聲提示，這時就停手。"],
  over: ["鎖過頭了", "螺絲會被拉長，螺牙和墊片也可能受損。"],
} as const;
const stateOf = (v: number) => (v < SET ? "loose" : v < OVER ? "right" : "over");
const angleOf = (v: number) => -24 + v * 0.48;

/** A click-type torque wrench: pull it across the scale and it gives way at the set value. */
export function TorqueInstrument() {
  const [value, setValue] = useState(6);
  const [clicks, setClicks] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const state = stateOf(value);

  const pull = (next: number) => {
    setValue((v) => {
      if (stateOf(v) === "loose" && next >= SET) {
        tick(28);
        setClicks((n) => n + 1);
      }
      return next;
    });
  };

  // Shown once when it comes into view: a pull up to the click. Taking hold of it stops that.
  useEffect(() => {
    let frame = 0;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return pull(SET + 2);
      const start = performance.now() + 500;
      const run = (now: number) => {
        if (touched.current) return;
        const t = Math.max(0, Math.min(1, (now - start) / 1900));
        pull(6 + (SET + 2 - 6) * t * t * (3 - 2 * t));
        if (t < 1) frame = requestAnimationFrame(run);
      };
      frame = requestAnimationFrame(run);
    }, { threshold: 0.7 });
    watch.observe(box.current!);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <figure className="instrument">
      <div ref={box} className="instrument-stage torque" data-state={state}>
        <svg viewBox="0 0 800 900" aria-hidden="true">
          <g transform="translate(400 830)">
            <path className="zone" d={arc(765, 0, SET)} />
            <path className="zone zone-right" d={arc(765, SET, OVER)} />
            <path className="zone zone-over" d={arc(765, OVER, 100)} />
            {Array.from({ length: 51 }, (_, i) => (
              <line key={i} transform={`rotate(${angleOf(i * 2)})`} y1={-748} y2={i % 5 ? -728 : -712} />
            ))}
            <circle r="92" className="pivot" />
            <circle r="74" className="pivot" />
          </g>
        </svg>
        <Image key={clicks} className={clicks ? "wrench clicked" : "wrench"} src="/tools/torque.webp" alt="" width={200} height={1538} sizes="100px"
          style={{ "--a": `${angleOf(value)}deg` } as CSSProperties} />
        <input type="range" min={0} max={100} value={Math.round(value)} aria-label="扭力扳手的施力" aria-valuetext={states[state][0]}
          onPointerDown={() => (touched.current = true)} onKeyDown={() => (touched.current = true)}
          onChange={(e) => {
            touched.current = true;
            pull(+e.target.value);
          }} />
      </div>
      <div className="instrument-track" style={{ "--v": value / 100 } as CSSProperties} aria-hidden="true"><span>過鬆</span><span>過緊</span></div>
      <figcaption><strong>{states[state][0]}</strong>{states[state][1]}</figcaption>
    </figure>
  );
}

function arc(r: number, from: number, to: number) {
  const at = (v: number) => {
    const a = angleOf(v) * rad;
    return `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`;
  };
  return `M${at(from)}A${r} ${r} 0 0 1 ${at(to)}`;
}
