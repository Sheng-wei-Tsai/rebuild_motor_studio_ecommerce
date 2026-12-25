import Image from "next/image";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getPublishedPostBySlug } from "@/lib/journal/store";
import { paired } from "@/lib/languages";
import { JournalMarkdown } from "@/components/journal/JournalMarkdown";
import "../../english.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const read = cache((slug: string) => getPublishedPostBySlug(slug).catch(() => undefined));
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const post = await read(slug);
  return post
    ? { title: { absolute: post.title + " | Haofada workshop journal" }, alternates: paired("/journal/" + slug, true) }
    : { title: "Workshop journal", robots: { index: false } };
}
export default async function Page({ params }: Props) {
  const post = await read((await params).slug);
  if (post === null) notFound();
  return (
    <article className="english enamel en-details" lang="en">
      <div className="container">
        <Link className="text-link" href="/en/journal">
          ← Workshop journal
        </Link>
        {!post ? (
          <h1>Journal temporarily unavailable</h1>
        ) : (
          <>
            <h1 lang="zh-Hant">{post.title}</h1>
            <p>
              {post.batchDate} · {post.bikeModel}
            </p>
            <p>Original notes in Chinese. Show the photos to the mechanic to ask about a similar job.</p>
            <div className="rider-photos">
              {post.photos.map((p, i) => (
                <Image
                  key={p.id}
                  src={p.publicUrl}
                  alt={"Workshop photo " + (i + 1)}
                  width={p.width ?? 800}
                  height={p.height ?? 600}
                  sizes="(max-width:700px) 100vw, 44vw"
                />
              ))}
            </div>
            <div lang="zh-Hant">
              <JournalMarkdown source={post.bodyMarkdown} />
            </div>
          </>
        )}
        <Link className="text-link" href="/en/booking">
          Plan a workshop visit →
        </Link>
      </div>
    </article>
  );
}
