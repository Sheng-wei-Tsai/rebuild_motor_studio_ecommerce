"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { ShopPhoto } from "@/components/Photos";
import type { Case } from "@/lib/cases-data";
import { services } from "@/lib/data";
import { casePhoto } from "@/lib/photos";

/** A native modal dialog: the browser keeps focus inside, closes on Esc and returns focus after. */
export function CaseDetail({ c, onClose }: { c: Case; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const service = services.find((s) => s.id === c.relatedServiceId);

  // No close() on cleanup: Strict Mode's second mount would then receive the first one's close event.
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog ref={dialog} className="case-dialog" aria-label={c.title} onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="case-dialog-bar">
        <strong>{c.title}</strong>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="關閉案例">關閉</button>
      </div>
      <div className="case-dialog-body">
        <time dateTime={c.date}>{c.date.replaceAll("-", "/")}</time>
        <p>{c.description}</p>
        <div className="case-photos">
          {c.images.map((src, i) => (
            <ShopPhoto key={src} photo={casePhoto(src, `${c.title}，施工照片 ${i + 1}`)} sizes="(max-width:699px) 100vw, 500px" />
          ))}
        </div>
        <div className="button-row">
          {service && <Link className="button" href={`/booking?service=${service.id}`}>預約{service.plainName}</Link>}
          <button className="button button-plain" type="button" onClick={() => dialog.current?.close()}>回案例列表</button>
        </div>
      </div>
    </dialog>
  );
}
