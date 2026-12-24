"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { tick } from "@/lib/tick";
import type { Sprayer } from "./film";

type Props = { before: string; after: string; width: number; height: number };
type Controls = { all(): void; reset(): void };

// public/wurth/held.webp, as fractions of the picture: the end of the straw, the foot, the width of the can; and how far it leans
const CAN = { width: 520, height: 1204, tipX: 0.187, tipY: 0.0965, footX: 0.614, footY: 0.963, body: 0.57, lean: 2 };
// public/chest/row-can-*.webp, the same can on the hero's bench: its foot and its width
const BENCH = { wide: { footX: 0.617, footY: 0.973, body: 0.551 }, tall: { footX: 0.6225, footY: 0.966, body: 0.5325 } };
const LEAN = -30; // degrees: the can tips towards the part while it sprays
const REST = -4;
const DEG = Math.PI / 180;

/**
 * One float bowl, before and after. The visitor holds the button down and the can sprays wherever it is moved: foam
 * lands, lifts the grime, runs off, and the shop's own "after" photo is what is left.
 * Without a script or WebGL, or with reduced motion, both photos stand side by side instead.
 */
export function Spray({ before, after, width, height }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLButtonElement>(null);
  const part = useRef<HTMLCanvasElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const can = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"pair" | "still" | "dirty" | "clean">("pair");
  const controls = useRef<Controls>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = root.current!;
    const button = target.current!;
    const mist = air.current!;
    const holder = can.current!;
    const g = mist.getContext("2d");
    if (!g) return;
    const off = new AbortController();
    const { signal } = off;
    let sprayer: Sprayer | null = null;
    let state: "dirty" | "clean" = "dirty";
    let frame = 0;
    let last = 0;
    let unit = 1; // width of the part on screen
    let ratio = 1;
    // positions are fractions of the part, so nothing jumps when the window is resized
    const rest = { x: box.clientWidth < 420 ? 0.88 : 1.03, y: 0.3 };
    const aim = { x: 0.5, y: 0.5 };
    const tip = { ...rest, lean: REST };
    let present = false;
    let pressed = false;
    let auto = 0;
    let drops: { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number }[] = [];
    const keys = new Set<string>();

    const place = () => {
      const w = unit * canShare();
      const h = (w * CAN.height) / CAN.width;
      holder.style.transform = `translate(${tip.x * unit - w * CAN.tipX}px,${tip.y * unit - h * CAN.tipY}px) rotate(${tip.lean}deg)`;
    };
    const canShare = () => (unit < 420 ? 0.31 : 0.29);

    /** Tell the can on the bench where to land, so that it becomes the one in the visitor's hand. */
    const meet = () => {
      const bench = box.closest(".wash")?.querySelector<HTMLElement>(".bench-can");
      if (!bench?.offsetWidth) return;
      const [frame, stage] = [box.closest(".wash-scene")!, button].map((e) => e.getBoundingClientRect());
      const foot = BENCH[matchMedia("(min-width: 900px)").matches ? "wide" : "tall"];
      const w = unit * canShare();
      const h = (w * CAN.height) / CAN.width;
      // from the end of the straw to the foot of the can, turned as it rests
      const [fx, fy] = [w * (CAN.footX - CAN.tipX), h * (CAN.footY - CAN.tipY)];
      const [c, s] = [Math.cos(REST * DEG), Math.sin(REST * DEG)];
      const x = stage.left - frame.left + rest.x * unit + fx * c - fy * s;
      const y = stage.top - frame.top + rest.y * unit + fx * s + fy * c;
      bench.style.setProperty("--to-x", `${x - bench.offsetLeft - bench.offsetWidth * foot.footX}px`);
      bench.style.setProperty("--to-y", `${y - bench.offsetTop - bench.offsetHeight * foot.footY}px`);
      bench.style.setProperty("--to-k", String((w * CAN.body) / (bench.offsetWidth * foot.body)));
      bench.style.setProperty("--to-r", `${CAN.lean + REST}deg`);
      bench.dataset.lands = "";
    };

    const size = () => {
      unit = button.clientWidth;
      if (!unit) return;
      const dpr = Math.min(devicePixelRatio, 2);
      sprayer?.resize(unit * dpr);
      ratio = Math.min(dpr, 1.5);
      mist.width = mist.clientWidth * ratio;
      mist.height = mist.clientHeight * ratio;
      holder.style.width = `${unit * canShare()}px`;
      place();
      meet();
    };

    /** The jet: a narrow cone of fine droplets from the straw to where it lands, and a little that bounces off. */
    const jet = (x0: number, y0: number, x1: number, y1: number, dt: number) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const a = Math.atan2(y1 - y0, x1 - x0);
      const amount = Math.min(26, Math.round(dt * 900));
      for (let i = 0; i < amount; i++) {
        const spread = (Math.random() + Math.random() - 1) * 0.2;
        const speed = len * (6 + Math.random() * 4);
        const start = Math.random() * 0.3;
        drops.push({ x: x0 + Math.cos(a) * len * start, y: y0 + Math.sin(a) * len * start, vx: Math.cos(a + spread) * speed, vy: Math.sin(a + spread) * speed,
          age: 0, life: (len * (1 - start) * (0.86 + Math.random() * 0.26)) / speed, size: unit * (0.0016 + Math.random() * 0.0028) });
      }
      for (let i = 0; i < 2; i++) {
        const b = a + Math.PI + (Math.random() - 0.5) * 2.3;
        const v = unit * (0.06 + Math.random() * 0.2);
        drops.push({ x: x1 + (Math.random() - 0.5) * unit * 0.09, y: y1 + (Math.random() - 0.5) * unit * 0.09, vx: Math.cos(b) * v, vy: Math.sin(b) * v - unit * 0.03,
          age: 0, life: 0.35 + Math.random() * 0.4, size: unit * (0.006 + Math.random() * 0.014) });
      }
    };
    const paint = (spraying: boolean, dt: number) => {
      const w = mist.clientWidth;
      const h = mist.clientHeight;
      const ox = (w - unit) / 2;
      const oy = (h - button.clientHeight) / 2;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, w, h);
      g.translate(ox, oy);
      const x0 = tip.x * unit;
      const y0 = tip.y * unit;
      const x1 = hit.x * unit;
      const y1 = hit.y * unit;
      if (spraying) {
        jet(x0, y0, x1, y1, dt);
        const a = Math.atan2(y1 - y0, x1 - x0);
        const len = Math.hypot(x1 - x0, y1 - y0);
        for (const [open, strength] of [[0.23, 0.16], [0.13, 0.26], [0.05, 0.42]]) {
          const cone = g.createLinearGradient(x0, y0, x1, y1);
          cone.addColorStop(0, `rgba(246,250,252,${strength * 1.7})`);
          cone.addColorStop(0.55, `rgba(240,246,250,${strength})`);
          cone.addColorStop(1, "rgba(236,243,248,0)");
          g.fillStyle = cone;
          g.beginPath();
          g.moveTo(x0, y0);
          g.arc(x0, y0, len, a - open, a + open);
          g.fill();
        }
      }
      drops = drops.filter((p) => (p.age += dt) < p.life);
      for (const p of drops) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const k = p.age / p.life;
        const soft = p.size > unit * 0.005;
        if (soft) {
          const r = p.size * (1 + k * 2.6);
          const puff = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          puff.addColorStop(0, `rgba(240,246,250,${0.2 * (1 - k)})`);
          puff.addColorStop(1, "rgba(240,246,250,0)");
          g.fillStyle = puff;
          g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        } else {
          g.strokeStyle = `rgba(250,252,253,${0.62 * (1 - k * 0.7)})`;
          g.lineWidth = p.size;
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x - p.vx * 0.006, p.y - p.vy * 0.006);
          g.stroke();
        }
      }
    };

    const hit = { x: 0.5, y: 0.5 };
    const run = (now: number) => {
      const dt = Math.min(0.04, Math.max(0, now - last) / 1000 || 0.016); // the first frame may be stamped before last
      last = now;
      const tall = button.clientHeight / unit;
      if (!tall) return void (frame = 0);
      for (const k of keys) {
        if (k === "ArrowLeft") aim.x -= dt * 0.55;
        if (k === "ArrowRight") aim.x += dt * 0.55;
        if (k === "ArrowUp") aim.y -= dt * 0.55;
        if (k === "ArrowDown") aim.y += dt * 0.55;
      }
      aim.x = Math.min(1, Math.max(0, aim.x));
      aim.y = Math.min(tall, Math.max(0, aim.y));
      if (auto) {
        // the rest in one go: five passes across, top to bottom, like a person would
        auto += dt / 3.1;
        const lane = Math.min(4.999, (auto - 1) * 5);
        const along = lane % 1;
        const ease = along * along * (3 - 2 * along);
        aim.x = 0.1 + 0.8 * (Math.floor(lane) % 2 ? 1 - ease : ease);
        aim.y = tall * (0.1 + 0.8 * (lane / 5)) + Math.sin(along * 6) * 0.015;
      }
      const holding = present || auto > 0;
      const lean = holding ? LEAN + (aim.x - 0.5) * 8 : REST;
      const reach = unit < 420 ? 0.3 : 0.25;
      const goal = holding ? { x: aim.x + Math.cos(lean * DEG) * reach, y: aim.y + Math.sin(lean * DEG) * reach } : rest;
      // the can has weight: it trails the hand a little
      const pull = 1 - Math.exp(-dt * (holding ? 17 : 6));
      tip.x += (goal.x - tip.x) * pull;
      tip.y += (goal.y - tip.y) * pull;
      tip.lean += (lean - tip.lean) * (1 - Math.exp(-dt * 9));
      const close = Math.hypot(goal.x - tip.x, goal.y - tip.y) < 0.2;
      const spraying = state === "dirty" && close && (pressed || keys.has(" ") || auto > 0);
      hit.x = tip.x - Math.cos(tip.lean * DEG) * reach;
      hit.y = tip.y - Math.sin(tip.lean * DEG) * reach;
      if (spraying) {
        tip.x += (Math.random() - 0.5) * 0.0016;
        tip.y += (Math.random() - 0.5) * 0.0016;
        sprayer!.spray(hit.x, hit.y / tall, auto ? 0.125 : unit < 420 ? 0.12 : 0.1, dt, auto ? 1.9 : 1);
      }
      place();
      paint(spraying, dt);
      let moving = sprayer!.step(dt);
      if (state === "dirty" && (auto >= 2 || sprayer!.left() < 0.09)) {
        state = "clean";
        auto = 0;
        sprayer!.finish();
        moving = true;
        setMode("clean");
        tick(16);
      }
      box.dataset.left = sprayer!.left().toFixed(2);
      const settled = Math.hypot(goal.x - tip.x, goal.y - tip.y) < 0.002 && Math.abs(lean - tip.lean) < 0.1;
      if (moving || spraying || drops.length || auto || keys.size || !settled) frame = requestAnimationFrame(run);
      else frame = 0;
    };
    const wake = () => {
      // without a width (not laid out yet) the limits of the part, and so the aim, would come out as 0 or NaN
      if (!frame && sprayer && unit > 1 && button.clientWidth) {
        last = performance.now();
        frame = requestAnimationFrame(run);
      }
    };
    const reset = () => {
      state = "dirty";
      auto = 0;
      pressed = false;
      sprayer?.reset();
      setMode("dirty");
      wake();
    };
    controls.current = {
      all() {
        if (state === "dirty" && !auto) auto = 1;
        wake();
      },
      reset,
    };

    const follow = (e: PointerEvent) => {
      const b = button.getBoundingClientRect();
      aim.x = (e.clientX - b.left) / b.width;
      aim.y = (e.clientY - b.top) / b.width;
    };
    let hold = 0;
    let from = { x: 0, y: 0 };
    let steady = false; // a finger that has rested on the part sprays; one that just passes scrolls the page
    const release = () => {
      clearTimeout(hold);
      pressed = steady = false;
      wake();
    };
    button.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      present = true;
      follow(e);
      wake();
    }, { signal });
    button.addEventListener("pointerdown", (e) => {
      if (auto || e.button) return;
      present = true;
      from = { x: e.clientX, y: e.clientY };
      follow(e);
      button.setPointerCapture(e.pointerId);
      if (e.pointerType === "touch") hold = window.setTimeout(() => {
        pressed = steady = true;
        wake();
      }, 130);
      else pressed = true;
      wake();
    }, { signal });
    button.addEventListener("pointermove", (e) => {
      if (auto) return;
      follow(e);
      // the browser hands over sideways strokes itself (touch-action: pan-y), so those spray at once
      if (e.pointerType === "touch" && Math.abs(e.clientX - from.x) > 6 + Math.abs(e.clientY - from.y)) pressed = true;
      wake();
    }, { signal });
    for (const type of ["pointerup", "pointercancel"] as const) button.addEventListener(type, (e) => {
      release();
      if (e.pointerType !== "mouse") present = false;
    }, { signal });
    button.addEventListener("pointerleave", () => {
      if (!pressed) present = false;
      wake();
    }, { signal });
    button.addEventListener("touchmove", (e) => steady && e.cancelable && e.preventDefault(), { signal, passive: false });
    button.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    button.addEventListener("keydown", (e) => {
      const key = e.key === "Enter" ? " " : e.key;
      if (key !== " " && !key.startsWith("Arrow")) return;
      e.preventDefault();
      present = true;
      keys.add(key);
      wake();
    }, { signal });
    button.addEventListener("keyup", (e) => {
      keys.delete(e.key === "Enter" ? " " : e.key);
      if (e.key === " ") e.preventDefault();
    }, { signal });
    button.addEventListener("blur", () => {
      keys.clear();
      present = false;
      wake();
    }, { signal });
    // a screen reader presses the button without a pointer or a key: clean the part for them
    button.addEventListener("click", (e) => {
      if (e.detail === 0 && !keys.size) controls.current?.all();
    }, { signal });

    const sizes = new ResizeObserver(() => {
      size();
      wake();
    });
    const load = async () => {
      const [{ createSprayer }, ...images] = await Promise.all([
        import("./film"),
        ...[before, after].map(async (src) => {
          const img = new window.Image();
          img.src = src;
          await img.decode();
          return img;
        }),
      ]);
      if (signal.aborted) return;
      sprayer = createSprayer(part.current!, images[0], images[1]);
      if (!sprayer) return setMode("still"); // no WebGL
      setMode("dirty");
      sizes.observe(button);
      const bench = box.closest(".wash")?.querySelector(".bench-can");
      if (bench) sizes.observe(bench);
    };
    // both photos are already on the page; the can comes out when the visitor is near
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      load().catch(() => setMode("still"));
    }, { rootMargin: "600px" });
    watch.observe(box);
    return () => {
      off.abort();
      watch.disconnect();
      sizes.disconnect();
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      sprayer?.destroy();
      controls.current = null;
      setMode("pair");
    };
  }, [before, after]);

  return (
    <div className="spray" data-mode={mode} ref={root}>
      <div className="spray-stage">
        <div className="spray-photos">
          <figure className="spray-before">
            <Image src={before} alt="清洗前的化油器浮筒室，積滿油垢與沉積物" width={width} height={height} unoptimized />
            <figcaption>清洗前</figcaption>
          </figure>
          <figure className="spray-after">
            <Image src={after} alt="同一個浮筒室清洗後，露出金屬原色與油針座" width={width} height={height} unoptimized />
            <figcaption>清洗後</figcaption>
          </figure>
        </div>
        <canvas ref={part} className="spray-part" aria-hidden="true" />
        <canvas ref={air} className="spray-air" aria-hidden="true" />
        <div ref={can} className="spray-can" aria-hidden="true">
          <Image src="/wurth/held.webp" alt="" width={CAN.width} height={CAN.height} unoptimized />
        </div>
        <button ref={target} className="spray-target" type="button" aria-label="用化油器清潔劑噴洗浮筒室。按住空白鍵噴，方向鍵移動。" />
      </div>
      <p className="spray-actions">
        <button className="button" type="button" onClick={() => (mode === "clean" ? controls.current?.reset() : controls.current?.all())}>
          {mode === "clean" ? "再洗一次" : "幫我洗乾淨"}
        </button>
      </p>
    </div>
  );
}
