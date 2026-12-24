import Link from "next/link";
import { ShopPhoto } from "@/components/Photos";
import { shopPhotos } from "@/lib/photos";
import { JournalCard } from "./JournalCard";
import { byMonth, filterPosts, type Filter, type JournalView, type Option } from "./view";

const STEP = 24;

function href({ bike, tag, show }: Filter & { show?: number }) {
  const q = new URLSearchParams();
  if (bike) q.set("bike", bike);
  if (tag) q.set("tag", tag);
  if (show) q.set("show", String(show));
  return q.size ? `/journal?${q}` : "/journal";
}

function Row({ label, all, options, current, to }: { label: string; all: string; options: Option[]; current?: string; to: (name?: string) => string }) {
  return (
    <nav className="journal-row" aria-label={label}>
      <div className="pick-links">
        <Link href={to()} scroll={false} aria-current={current ? undefined : "page"}>{all}</Link>
        {options.map((o) => (
          <Link key={o.name} href={to(o.name)} scroll={false} aria-current={current === o.name ? "page" : undefined}>{o.name}<small>{o.count}</small></Link>
        ))}
      </div>
    </nav>
  );
}

/** Every published job, newest first. The latest one leads; the rest hang by month. */
export function JournalWall({ posts, wanted, show = STEP }: { posts: JournalView[]; wanted: Filter; show?: number }) {
  if (!posts.length) return (
    <section className="enamel journal journal-none">
      <div className="container">
        <ShopPhoto photo={shopPhotos.lift} sizes="(max-width:899px) 100vw, 720px" loading="eager" />
        <div>
          <h2>日誌還沒有公開的文章</h2>
          <p>師傅收工後會把當天的施工照片放上來。以前修過的車，可以先看施工案例。</p>
          <p className="button-row"><Link className="button" href="/cases">看施工案例</Link></p>
        </div>
      </div>
    </section>
  );
  const { active, brand, brands, models, tags, shown } = filterPosts(posts, wanted);
  const filtered = Boolean(active.bike || active.tag);
  const page = shown.slice(0, show);
  const [lead, ...rest] = page;
  const left = shown.length - page.length;
  return (
    <section className="enamel journal">
      <div className="container">
        {(posts.length > 3 || filtered) && (
          <div className="journal-filters">
            {brands.length > 1 || brand ? <Row label="依廠牌篩選" all="全部廠牌" options={brands} current={brand} to={(bike) => href({ bike, tag: active.tag })} /> : null}
            {models.length > 1 && <Row label="依車款篩選" all={`${brand} 全部`} options={models} current={active.bike === brand ? undefined : active.bike} to={(bike) => href({ bike: bike ?? brand, tag: active.tag })} />}
            {tags.length > 1 || active.tag ? <Row label="依工項篩選" all="全部工項" options={tags} current={active.tag} to={(tag) => href({ bike: active.bike, tag })} /> : null}
          </div>
        )}
        {filtered && <p className="journal-found" role="status">{[active.bike, active.tag].filter(Boolean).join("、")}：{shown.length} 篇</p>}
        {lead ? <JournalCard post={lead} lead /> : <p>沒有同時符合這兩項的日誌。<Link href="/journal">看全部日誌</Link></p>}
        {rest.length > 0 && (filtered || rest.length < 7
          ? <div className="journal-grid journal-rest">{rest.map((p) => <JournalCard key={p.id} post={p} level={2} />)}</div>
          : byMonth(rest).map(({ month, posts }) => (
            <section key={month} aria-labelledby={`m${month}`}>
              <h2 className="journal-month" id={`m${month}`}>{+month.slice(0, 4)} 年 {+month.slice(5)} 月</h2>
              <div className="journal-grid">{posts.map((p) => <JournalCard key={p.id} post={p} />)}</div>
            </section>
          )))}
        {left > 0 && <p className="journal-more"><Link className="button button-plain" href={href({ ...active, show: show + STEP })} scroll={false}>再看 {Math.min(left, STEP)} 篇</Link></p>}
      </div>
    </section>
  );
}
