import { paired } from "@/lib/languages";
import type { Metadata } from "next";
import Link from "next/link";
import { LetteredHeading } from "@/components/Lettering";
import { JournalCta } from "@/components/journal/JournalCta";
import { JournalUnavailable } from "@/components/journal/JournalUnavailable";
import { JournalWall } from "@/components/journal/JournalWall";
import { listPublishedPosts } from "@/lib/journal/store";
import "./journal.css";

// Newly published LINE / Shortcut posts must show up immediately.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "維修日誌｜天母機車行施工紀錄",
  description:
    "好發達車業維修日誌：天母、士林在地機車行的每日施工紀錄，包含大保養、換機油、傳動清潔、煞車與化油器整理，以實拍照片記錄每一台車。",
  alternates: paired("/journal"),
  openGraph: {
    title: "維修日誌｜天母好發達車業",
    description: "天母、士林在地機車行的每日施工紀錄。",
    type: "website",
    locale: "zh_TW",
  },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function JournalPage({ searchParams }: Props) {
  const query = await searchParams;
  const text = (key: string) => (typeof query[key] === "string" ? query[key] : undefined);
  const posts = await listPublishedPosts().catch(() => null);
  if (!posts) return (
    <JournalUnavailable />
  );
  return (
    <>
      <section className="wall lit journal-head">
        <div className="container">
          <LetteredHeading id="journal" text="今天，在天母修了什麼" />
          <div>
            <p>師傅收工前用手機拍下的施工紀錄。每張照片上線前都已移除 GPS 定位，並確認未露出車牌與人臉。</p>
            <p>想先查資料，可以看<Link href="/guide">保養指南</Link>或做<Link href="/check">車況快篩</Link>。</p>
          </div>
        </div>
      </section>
      <JournalWall posts={posts} wanted={{ bike: text("bike"), tag: text("tag") }} show={Number(text("show")) || undefined} />
      <JournalCta />
    </>
  );
}
