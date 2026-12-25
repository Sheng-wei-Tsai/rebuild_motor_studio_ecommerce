import Image from "next/image";
import type { CSSProperties } from "react";
import type { JournalPhoto } from "@/lib/journal/types";
import { ratio } from "./view";

/** Photos in justified rows: every one whole, whichever way the phone was held. */
export function PhotoFlow({ photos, alt, first = 0 }: { photos: JournalPhoto[]; alt: string; first?: number }) {
  if (!photos.length) return null;
  return (
    <div className="photo-flow">
      {photos.map((p, i) => (
        <figure key={p.id} className="journal-figure" style={{ "--r": ratio(p) } as CSSProperties}>
          <Image src={p.publicUrl} alt={`${alt} 施工照片 ${first + i + 1}`} width={p.width ?? 800} height={p.height ?? 600} sizes={`(max-width:899px) 100vw, ${Math.min(800, Math.round(ratio(p) * 620))}px`} loading="lazy" />
        </figure>
      ))}
    </div>
  );
}
