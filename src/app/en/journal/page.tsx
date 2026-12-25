import Link from "next/link";
import { listPublishedPosts } from "@/lib/journal/store";
import "../english.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: { absolute: "Workshop journal | Haofada Motor Studio" },
  alternates: {canonical:"/en/journal",languages:{en:"/en/journal","zh-Hant":"/journal"}},
  description: "Recent workshop notes from our mechanics in Tianmu, Taipei.",
};
export default async function Journal() {
  const posts = await listPublishedPosts().catch(() => null);
  return <article lang="en" className="english wall lit"><div className="container en-details">
    <p className="workshop-tag">HAOFADA　/　TIANMU</p>
    <h1>Workshop journal</h1>
    {posts?.length ? <><p>Our mechanics write their notes in Chinese. Open an entry for the original post and photos.</p>
      <ul>{posts.filter(p=>p.slug).map(p=><li key={p.id}><Link className="text-link" lang="zh-Hant" href={"/en/journal/"+p.slug}>{p.title}</Link></li>)}</ul></>
      : <p>{posts ? "There are no new entries yet." : "The journal is temporarily unavailable."}</p>}
    <Link className="text-link" href="/en/cases">Explore workshop projects in English →</Link>
  </div></article>;
}
