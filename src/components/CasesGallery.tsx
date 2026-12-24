"use client";
import { useState } from "react";
import { CaseDetail } from "@/components/CaseDetail";
import { PhotoRow } from "@/components/Photos";
import { cases } from "@/lib/cases-data";
import { casePhoto } from "@/lib/photos";

export function CasesGallery({ initial }: { initial?: string }) {
  const [openId, setOpenId] = useState(cases.find((c) => c.id === initial)?.id ?? null);
  const open = cases.find((c) => c.id === openId);

  return (
    <div className="container case-list">
      {cases.map((c) => {
        const photos = c.featured.map((src, i) => casePhoto(src, `${c.title}，施工照片 ${i + 1}`));
        const ratio = photos.reduce((sum, p) => sum + p.width / p.height, 0);
        return (
          // --row caps the row's height; short rows leave room for the text beside them.
          <article key={c.id} className={ratio < 1.8 ? "case beside" : "case"} style={{ "--row": ratio } as React.CSSProperties}>
            <header>
              <h2>{c.title}</h2>
              <time dateTime={c.date}>{c.date.replaceAll("-", "/")}</time>
              <p>{c.excerpt}</p>
            </header>
            <button type="button" onClick={() => setOpenId(c.id)} aria-haspopup="dialog">
              <PhotoRow photos={photos} sizes={`(max-width:699px) 100vw, ${Math.round(100 / photos.length)}vw`} />
              <span>看{c.title}的 {c.images.length} 張照片</span>
            </button>
          </article>
        );
      })}
      {open && <CaseDetail key={open.id} c={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}
