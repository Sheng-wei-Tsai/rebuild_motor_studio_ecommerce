"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { tick } from "@/lib/tick";

type Props = { before: string; after: string; width: number; height: number };

/**
 * One float bowl, before and after. The visitor rubs the old photo off with a finger or the mouse.
 * Without a script, or with reduced motion, both photos stand side by side instead.
 */
export function Wipe({ before, after, width, height }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"pair" | "dirty" | "clean">("pair");
  const wipe = useRef<{ all(): void; reset(): void }>(null);

  useEffect(() => {
    const c = canvas.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    if (still.matches) return;
    const g = c.getContext("2d")!;
    const probe = document.createElement("canvas");
    probe.width = probe.height = 28;
    const pg = probe.getContext("2d", { willReadFrequently: true })!;
    const img = new window.Image();
    let last: { x: number; y: number } | null = null;
    let frame = 0;
    let full = 1;
    let done = false;
    const off = new AbortController();
    const { signal } = off;

    const left = () => {
      pg.clearRect(0, 0, 28, 28);
      pg.drawImage(c, 0, 0, 28, 28);
      const { data } = pg.getImageData(0, 0, 28, 28);
      let sum = 0;
      for (let i = 3; i < data.length; i += 4) sum += data[i];
      return sum;
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      done = false;
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, width, height);
      g.drawImage(img, 0, 0, width, height);
      full = left();
      setMode("dirty");
    };
    /** A folded cloth: a soft middle, and a few threads that reach further and miss spots. */
    const rub = (x: number, y: number, r: number) => {
      g.globalCompositeOperation = "destination-out";
      const from = last ?? { x, y };
      const n = Math.max(1, Math.round(Math.hypot(x - from.x, y - from.y) / (r * 0.22)));
      for (let i = 1; i <= n; i++) {
        const px = from.x + ((x - from.x) * i) / n;
        const py = from.y + ((y - from.y) * i) / n;
        const s = g.createRadialGradient(px, py, r * 0.25, px, py, r);
        s.addColorStop(0, "rgba(0,0,0,.6)");
        s.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = s;
        g.fillRect(px - r, py - r, r * 2, r * 2);
        g.fillStyle = "rgba(0,0,0,.3)";
        for (let k = 0; k < 4; k++) {
          const a = k * 2.4 + py * 0.01;
          g.beginPath();
          g.arc(px + Math.cos(a) * r * 0.9, py + Math.sin(a) * r * 0.9, r * 0.09, 0, 7);
          g.fill();
        }
      }
      last = { x, y };
    };
    /** The rest in one go: three broad strokes across. */
    const all = () => {
      if (done) return;
      done = true;
      last = null;
      const start = performance.now();
      const run = (now: number) => {
        const t = Math.min(1, (now - start) / 1150);
        const lane = Math.min(3.999, t * 4);
        const along = lane % 1;
        const back = Math.floor(lane) % 2;
        rub((back ? 1 - along : along) * width, ((Math.floor(lane) + 0.5) / 4) * height + Math.sin(along * 3) * 20, height * 0.24);
        if (t < 1) frame = requestAnimationFrame(run);
        else {
          g.clearRect(0, 0, width, height);
          last = null;
          setMode("clean");
          tick(16);
        }
      };
      frame = requestAnimationFrame(run);
    };
    wipe.current = { all, reset };

    const at = (e: PointerEvent) => {
      const b = c.getBoundingClientRect();
      return [((e.clientX - b.left) / b.width) * width, ((e.clientY - b.top) / b.height) * height] as const;
    };
    let moves = 0;
    c.addEventListener("pointerdown", (e) => {
      if (done) return;
      last = null;
      c.setPointerCapture(e.pointerId);
      rub(...at(e), 46);
    }, { signal });
    c.addEventListener("pointermove", (e) => {
      // a mouse wipes on the way past; a finger has to press, and moving it up or down scrolls the page
      if (done || (e.pointerType !== "mouse" && !e.buttons)) return;
      rub(...at(e), e.pointerType === "touch" ? 62 : 46);
      if (++moves % 12 === 0 && left() < full * 0.34) all();
    }, { signal });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) c.addEventListener(type, () => (last = null), { signal });

    // the dirty photo is already on the page; draw it once the visitor is near
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      img.src = before;
      img.decode().then(() => !signal.aborted && reset(), () => {});
    }, { rootMargin: "300px" });
    watch.observe(c);
    return () => {
      off.abort();
      watch.disconnect();
      cancelAnimationFrame(frame);
      setMode("pair");
    };
  }, [before, width, height]);

  return (
    <div className="wipe" data-mode={mode}>
      <div className="wipe-photos">
        <figure className="wipe-before">
          <Image src={before} alt="清洗前的化油器浮筒室，積滿油垢與沉積物" width={width} height={height} unoptimized />
          <figcaption>清洗前</figcaption>
        </figure>
        <figure>
          <Image src={after} alt="同一個浮筒室清洗後，露出金屬原色與油針座" width={width} height={height} unoptimized />
          <figcaption>清洗後</figcaption>
        </figure>
        <canvas ref={canvas} width={width} height={height} aria-hidden="true" />
      </div>
      <p className="wipe-actions">
        <button className="button" type="button" onClick={() => (mode === "clean" ? wipe.current?.reset() : wipe.current?.all())}>
          {mode === "clean" ? "看清洗前" : "直接擦乾淨"}
        </button>
      </p>
    </div>
  );
}
