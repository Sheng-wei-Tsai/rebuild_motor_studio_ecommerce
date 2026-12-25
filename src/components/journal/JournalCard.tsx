import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Title } from "@/components/Title";
import { DayStamp } from "./DayStamp";
import { ratio, shortTitle, type JournalView } from "./view";

/** One job on the wall: its first photo, whole, with the day and what was done under it. */
export function JournalCard({ post, lead, level = 3 }: { post: JournalView; lead?: boolean; level?: 2 | 3 }) {
  const photo = post.photos[0];
  const Heading = lead || level === 2 ? "h2" : "h3";
  return (
    <Link className={`journal-card${lead ? " journal-lead" : ""}${photo ? "" : " no-photo"}`} href={`/journal/${post.slug}`} style={{ "--r": photo ? ratio(photo) : 1.2 } as CSSProperties}>
      {photo && (
        <span className="journal-print">
          <Image src={photo.publicUrl} alt="" width={photo.width ?? 800} height={photo.height ?? 600} sizes={lead ? "(max-width:899px) 100vw, 800px" : `(max-width:899px) min(100vw, ${Math.round(ratio(photo) * 306)}px), ${Math.round(ratio(photo) * 450)}px`} loading={lead ? "eager" : "lazy"} fetchPriority={lead ? "high" : undefined} />
        </span>
      )}
      <span className="journal-caption">
        <DayStamp date={post.batchDate} />
        <span>
          <Heading><Title>{shortTitle(post)}</Title></Heading>
          {(lead || !photo) && <span className="journal-summary">{post.summary}</span>}
          <span className="journal-facts">{[post.bikeModel, post.photos.length > 1 && `${post.photos.length} 張照片`].filter(Boolean).join("、")}</span>
        </span>
      </span>
    </Link>
  );
}
