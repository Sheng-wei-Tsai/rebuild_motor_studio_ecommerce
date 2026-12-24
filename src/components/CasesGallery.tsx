"use client";
import { useState } from "react";
import { CaseDetail } from "@/components/CaseDetail";
import { PhotoRow } from "@/components/Photos";
import { cases } from "@/lib/cases-data";
import { casePhoto } from "@/lib/photos";

/** Every job except the one already shown at the top of the page, and the dialog for all of them. */
export function CasesGallery({ initial, lead }: { initial?: string; lead: string }) {
  const [openId, setOpenId] = useState(cases.find((c) => c.id === initial)?.id ?? null);
  const open = cases.find((c) => c.id === openId);

  return (
    <div className="enamel case-list">
      {cases.filter((c) => c.id !== lead).map((c) => {
        const photos = c.featured.map((src, i) => casePhoto(src, `${c.title}，施工照片 ${i + 1}`));
        return (
          <article key={c.id} className="case container">
            <header>
              <time className="figures" dateTime={c.date}>{c.date.replaceAll("-", "/")}</time>
              <h2>{c.title}</h2>
              <p>{c.excerpt}</p>
            </header>
            {/* --row: the sum of the photos' ratios, which caps the height of the row */}
            <button type="button" onClick={() => setOpenId(c.id)} aria-haspopup="dialog"
              style={{ "--row": photos.reduce((sum, p) => sum + p.width / p.height, 0) } as React.CSSProperties}>
              <PhotoRow photos={photos} sizes={`(max-width:899px) 100vw, ${Math.round(66 / photos.length)}vw`} />
              <span>看{c.title}的 {c.images.length} 張照片</span>
            </button>
          </article>
        );
      })}
      {open && <CaseDetail key={open.id} c={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}
