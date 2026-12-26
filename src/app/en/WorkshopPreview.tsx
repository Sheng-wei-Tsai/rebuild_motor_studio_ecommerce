"use client";

import dynamic from "next/dynamic";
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
  return <Island embedded />;
}
