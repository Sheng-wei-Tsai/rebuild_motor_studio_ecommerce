"use client";

import { useEffect, useRef, useState } from "react";
import places from "@/lib/neon.json";
import { Art } from "./Art";
import "./neon.css";

const tubes = ["frame", "name", "road", "da"] as const;
const percent = (v: number) => `${v * 100}%`;

/**
 * The shop's name in neon. The picture is the sign switched off; each group of tubes has a picture of its own light,
 * which only has to fade in and out. It strikes once those have arrived, and its chain switches it off and on.
 * data-state: "wait" (dark, before the script or if it never comes), "on", "off". Without script it simply burns (neon.css).
 */
export function NeonSign() {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"wait" | "on" | "off">("wait");
  const [away, setAway] = useState(false);

  useEffect(() => {
    const el = box.current!;
    let gone = false;
    const lights = [...el.querySelectorAll<HTMLImageElement>(".neon-lit")];
    void Promise.allSettled(lights.map((i) => i.decode())).then(() => !gone && setState((s) => (s === "wait" ? "on" : s)));
    const watch = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting));
    watch.observe(el);
    return () => {
      gone = true;
      watch.disconnect();
    };
  }, []);

  return (
    <div ref={box} className="neon" data-state={state} data-away={away || undefined}>
      <Art name="halo" className="neon-halo" priority="low" />
      <Art name="sign" className="neon-sign" priority="high" />
      {tubes.map((id) => {
        const [left, top, width, height] = places[id];
        return (
          <Art key={id} name={`lit-${id}`} className={`neon-lit neon-${id}`} priority="low"
            style={{ left: percent(left), top: percent(top), width: percent(width), height: percent(height) }} />
        );
      })}
      <button type="button" className="neon-switch" aria-pressed={state !== "off"} aria-label="好發達霓虹燈招牌" title={state === "off" ? "拉一下，開燈" : "拉一下，關燈"}
        onClick={() => setState((s) => (s === "off" ? "on" : "off"))}>
        <Art name="pull" priority="low" />
      </button>
    </div>
  );
}
