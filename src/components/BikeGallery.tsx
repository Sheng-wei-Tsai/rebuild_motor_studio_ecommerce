"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { PublicVehicle } from "@/lib/vehicles/types";

/**
 * Every photo at the same height, uncropped, in one row that scrolls sideways.
 * Without JavaScript the row still scrolls and each photo opens by itself.
 */
export function BikeGallery({ name, photos }: { name: string; photos: PublicVehicle["photos"] }) {
  const rail = useRef<HTMLUListElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [fits, setFits] = useState(true);
  const many = photos.length > 1;

  const measure = useCallback(() => {
    const el = rail.current;
    if (!el) return;
    const middle = el.scrollLeft + el.clientWidth / 2;
    const slides = [...el.children] as HTMLElement[];
    // At either end the outer photo counts, although it never reaches the middle.
    if (el.scrollLeft <= 2) setAt(0);
    else if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 2) setAt(slides.length - 1);
    else setAt(slides.reduce((best, s, i) => (Math.abs(s.offsetLeft + s.offsetWidth / 2 - middle) < Math.abs(slides[best].offsetLeft + slides[best].offsetWidth / 2 - middle) ? i : best), 0));
    setFits(el.scrollWidth <= el.clientWidth + 2);
  }, []);
  useEffect(() => {
    const size = new ResizeObserver(measure);
    size.observe(rail.current!);
    return () => size.disconnect();
  }, [measure]);

  const slideTo = (i: number) => {
    const el = rail.current!;
    const slide = el.children[Math.max(0, Math.min(photos.length - 1, i))] as HTMLElement;
    el.scrollTo({ left: slide.offsetLeft + slide.offsetWidth / 2 - el.clientWidth / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const turn = (step: number) => setOpen((i) => (i === null ? i : (i + step + photos.length) % photos.length));
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") turn(-1);
    if (e.key === "ArrowRight") turn(1);
  };

  return (
    <section className="bike-gallery" aria-label={`${name}的照片`}>
      <ul ref={rail} onScroll={measure} data-fits={fits || undefined}>
        {photos.map((p, i) => (
          <li key={p.id} style={{ "--r": p.width / p.height } as CSSProperties}>
            <a href={p.src} onClick={(e) => {
              e.preventDefault();
              setOpen(i);
              viewer.current!.showModal();
            }}>
              <Image src={p.src} alt={`${name}，照片 ${i + 1}，點開放大`} width={p.width} height={p.height} sizes={`(max-width:899px) ${Math.round(74 * (p.width / p.height))}vw, ${Math.round(600 * (p.width / p.height))}px`} preload={i === 0} loading={i > 0 && i < 3 ? "eager" : undefined} />
            </a>
          </li>
        ))}
      </ul>
      {many && !fits && (
        <div className="container bike-turn">
          <button type="button" onClick={() => slideTo(at - 1)} disabled={at === 0}>上一張</button>
          <span className="figures" aria-live="polite"><span className="vh">第 </span>{at + 1}<i aria-hidden="true"> / </i><span className="vh">張，共 </span>{photos.length}<span className="vh"> 張</span></span>
          <button type="button" onClick={() => slideTo(at + 1)} disabled={at === photos.length - 1}>下一張</button>
        </div>
      )}
      <dialog ref={viewer} className="bike-viewer" aria-label={`${name}，放大的照片`} onKeyDown={keys} onClose={() => {
        if (open !== null) slideTo(open);
        setOpen(null);
      }}>
        {/* The file itself, at full size. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {open !== null && <img src={photos[open].src} alt={`${name}，照片 ${open + 1}`} width={photos[open].width} height={photos[open].height} />}
        <div className="bike-turn">
          {many && <button type="button" onClick={() => turn(-1)}>上一張</button>}
          <button type="button" autoFocus onClick={() => viewer.current!.close()}>關閉</button>
          {many && <button type="button" onClick={() => turn(1)}>下一張</button>}
        </div>
      </dialog>
    </section>
  );
}
