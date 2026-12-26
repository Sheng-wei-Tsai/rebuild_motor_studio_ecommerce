"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import "../island/island.css";

const Island = dynamic(() => import("@/components/island/Island"), {
  ssr: false,
  loading: () => (
    <div
      className="miniature mini-embed"
      role="img"
      aria-label="Haofada's Tianmu workshop"
    >
      <div className="mini-poster" />
      <div className="mini-status">Tianmu workshop</div>
    </div>
  ),
});

export default function WorkshopPreview() {
  // The masthead wraps on narrow or enlarged screens, so measure where the hero starts.
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(".en-welcome");
    if (!hero) return;
    const measure = () => {
      const top = hero.getBoundingClientRect().top + window.scrollY;
      hero.style.setProperty("--masthead", `${top}px`);
    };
    const observer = new ResizeObserver(measure);
    document
      .querySelectorAll(".shop-band, .site-header")
      .forEach((bar) => observer.observe(bar));
    return () => observer.disconnect();
  }, []);
  return <Island embedded />;
}
