"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { tick } from "@/lib/tick";

/** Half the width across the flats of the socket's hexagon, in the drawing's own units (scripts/chest/macro.py). */
const FLAT = 62;
const rad = Math.PI / 180;
/** The bolt that is one size too small for this socket. */
const SMALL = 0.93;
const reach = (FLAT * SMALL) / Math.cos(30 * rad);
/** How far the socket turns before it touches that bolt, and where on each face it then touches. */
const SLACK = 30 - Math.acos(FLAT / reach) / rad;
const TOUCH = reach * Math.sin((30 - SLACK) * rad);
const FULL = FLAT * Math.tan(30 * rad);

const SWING = 26; // degrees the handle moves from one end of the scale to the other
const angleOf = (v: number) => (v / 100 - 0.5) * SWING;
const SET = 60;
const OVER = 74;
const BITE = (SLACK / SWING) * 100;
const SLIP = 72;

const says = {
  loose: ["還沒鎖緊", "六個面一起受力，不傷螺絲頭。再拉，拉到「喀」一聲。"],
  right: ["扭力到了，停手", "扳手「喀」一聲提示，這時就不再出力。"],
  over: ["鎖過頭了", "螺絲會被拉長，螺牙和墊片也可能受損。"],
  free: ["空轉，還沒咬到", "套筒大了一號，中間有空隙，要先轉一段才碰得到螺絲。"],
  corners: ["只有六個角受力", "紅色是受力的位置。力量全擠在角上，再用力就會滑掉。"],
  slipped: ["角磨圓了", "套筒滑過去，把六個角削掉。這顆螺絲，之後連對的套筒也咬不住。"],
} as const;

/**
 * One torque wrench on one bolt. Two things to find out by pulling the handle: a socket of the wrong size
 * rounds the bolt off, and with the right one the wrench tells you when to stop.
 */
export function WrenchBench() {
  const [fits, setFits] = useState(true);
  const [value, setValue] = useState(8);
  const [worn, setWorn] = useState(false);
  const [clicks, setClicks] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const drag = useRef<{ from: number; value: number } | null>(null);

  const state = fits ? (value < SET ? "loose" : value < OVER ? "right" : "over") : worn ? "slipped" : value < BITE ? "free" : "corners";
  const handle = angleOf(value);
  // the bolt follows the socket once they touch, until its corners give way
  const bolt = fits ? handle : angleOf(Math.min(Math.max(value, BITE), worn ? SLIP : 100)) - SLACK;

  const pull = (next: number) => {
    const to = Math.max(0, Math.min(100, next));
    if (fits && value < SET && to >= SET) {
      tick(28);
      setClicks((n) => n + 1);
    }
    if (!fits && !worn && to >= SLIP) {
      tick(60);
      setWorn(true);
      setClicks((n) => n + 1);
    }
    setValue(to);
  };
  const take = (next: number) => {
    touched.current = true;
    pull(next);
  };
  const choose = (next: boolean) => {
    touched.current = true;
    setFits(next);
    setWorn(false);
    setValue(8);
  };

  // Shown once when it comes into view: a pull up to the click. Taking hold of it stops that.
  const demo = useRef(pull);
  useEffect(() => {
    demo.current = pull;
  });
  useEffect(() => {
    let frame = 0;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      if (touched.current) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return demo.current(SET + 4);
      const start = performance.now() + 500;
      const run = (now: number) => {
        if (touched.current) return;
        const t = Math.max(0, Math.min(1, (now - start) / 2100));
        demo.current(8 + (SET + 4 - 8) * t * t * (3 - 2 * t));
        if (t < 1) frame = requestAnimationFrame(run);
      };
      frame = requestAnimationFrame(run);
    }, { threshold: 0.6 });
    watch.observe(box.current!);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  /** The direction of the pointer as seen from the bolt, in degrees. */
  const bearing = (e: PointerEvent) => {
    const r = box.current!.querySelector(".loupe")!.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) / rad;
  };

  return (
    <div className="bench-wrench" data-state={state}>
      <div ref={box} className="wrench-stage" style={{ "--a": `${handle}deg`, "--b": `${bolt}deg` } as CSSProperties}>
        <svg className="wrench-scale" viewBox="-1000 -1000 2000 2000" aria-hidden="true">
          <path d={arc(0, SET)} />
          <path className="zone-right" d={arc(SET, OVER)} />
          <path className="zone-over" d={arc(OVER, 100)} />
          {Array.from({ length: 26 }, (_, i) => (
            <line key={i} transform={`rotate(${angleOf(i * 4)})`} x1={966} x2={i % 5 ? 952 : 938} />
          ))}
        </svg>
        <div className="wrench-turn">
          <div key={clicks} className={clicks ? "wrench-body gave" : "wrench-body"}>
            <Image src="/tools/wrench-1.webp" alt="" width={1600} height={380} sizes="(max-width:899px) 600px, 1100px" />
            <Image className="wrench-light" src="/tools/wrench-2.webp" alt="" width={1600} height={380} sizes="(max-width:899px) 600px, 1100px" />
          </div>
          <div className="wrench-grip"
            onPointerDown={(e) => {
              if (e.button) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              touched.current = true;
              drag.current = { from: bearing(e), value };
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const turned = ((bearing(e) - drag.current.from + 540) % 360) - 180;
              take(drag.current.value + (turned / SWING) * 100);
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)} />
        </div>
        <div className="loupe" aria-hidden="true">
          <Image className="loupe-socket" src="/tools/socket.webp" alt="" width={760} height={760} sizes="400px" />
          <Image className="loupe-bolt" src={worn ? "/tools/bolt-worn.webp" : "/tools/bolt.webp"} alt="" width={580} height={580} sizes="310px"
            style={{ "--k": fits ? 0.985 : SMALL } as CSSProperties} />
          <svg className="loupe-force" viewBox="-105 -105 210 210">
            {[0, 60, 120, 180, 240, 300].map((turn) => (
              <line key={turn} transform={`rotate(${turn})`} y1={-FLAT + 0.5} y2={-FLAT + 0.5}
                {...(fits ? { x1: -FULL + 3, x2: FULL - 3 } : { x1: TOUCH + 2, x2: TOUCH - 9 })} />
            ))}
          </svg>
        </div>
      </div>
      <div className="wrench-controls">
        <fieldset>
          <legend>套筒尺寸</legend>
          <label><input type="radio" name="socket" checked={!fits} onChange={() => choose(false)} /><span>大了一號</span></label>
          <label><input type="radio" name="socket" checked={fits} onChange={() => choose(true)} /><span>剛好</span></label>
        </fieldset>
        <label className="wrench-pull">
          <span>拉扳手</span>
          <input type="range" min={0} max={100} value={Math.round(value)} aria-valuetext={says[state][0]} style={{ "--v": value / 100 } as CSSProperties} onChange={(e) => take(+e.target.value)} />
        </label>
        <p className="wrench-says"><strong>{says[state][0]}</strong>{says[state][1]}</p>
      </div>
    </div>
  );
}

function arc(from: number, to: number) {
  const at = (v: number) => `${(980 * Math.cos(angleOf(v) * rad)).toFixed(1)} ${(980 * Math.sin(angleOf(v) * rad)).toFixed(1)}`;
  return `M${at(from)}A980 980 0 0 1 ${at(to)}`;
}
