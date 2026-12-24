import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JournalArticle } from "@/components/journal/JournalArticle";
import { JournalWall } from "@/components/journal/JournalWall";
import { brandOf, byMonth, filterPosts, instagramUrl, manual, weave } from "@/components/journal/view";
import { BIKE_MODELS } from "@/lib/journal/copywriter";
import { journalFixture } from "../fixtures/journal";

const wall = (n: number, wanted = {}, show?: number) => renderToStaticMarkup(createElement(JournalWall, { posts: journalFixture(n), wanted, show }));
const article = (post: ReturnType<typeof journalFixture>[number]) => renderToStaticMarkup(createElement(JournalArticle, { post, guides: [], more: [] }));
const cards = (html: string) => html.match(/class="journal-card/g)?.length ?? 0;

describe("journal list", () => {
  it("knows the make of every model the copywriter can detect", () => {
    for (const m of BIKE_MODELS) expect(brandOf(m.label), m.label).not.toBe("");
    expect(brandOf("六代勁戰")).toBe("YAMAHA 山葉");
    expect(brandOf("沒聽過的車")).toBe("");
  });

  it("works with none, one, a few and many posts", () => {
    expect(wall(0)).toContain("日誌還沒有公開的文章");
    for (const n of [1, 3]) {
      expect(cards(wall(n))).toBe(n);
      expect(wall(n)).not.toContain("journal-filters");
    }
    expect(cards(wall(12))).toBe(12);
    expect(cards(wall(60))).toBe(24);
    expect(wall(60)).toContain("再看 24 篇");
    expect(cards(wall(60, {}, 72))).toBe(60);
    expect(wall(60, {}, 72)).not.toContain("再看");
  });

  it("offers only choices that lead to a post", () => {
    const posts = journalFixture(60);
    const start = filterPosts(posts, {});
    for (const bike of start.brands) {
      const { shown, tags, models } = filterPosts(posts, { bike: bike.name });
      expect(shown).toHaveLength(bike.count);
      for (const tag of tags) expect(filterPosts(posts, { bike: bike.name, tag: tag.name }).shown).toHaveLength(tag.count);
      for (const m of models) expect(filterPosts(posts, { bike: m.name }).shown).toHaveLength(m.count);
    }
    expect(filterPosts(posts, { bike: "不存在", tag: "也不存在" }).shown).toHaveLength(60);
    expect(wall(60, { bike: "偉士牌", tag: "電瓶" })).toContain("沒有同時符合這兩項的日誌");
  });

  it("puts each month together even when posts were published out of order", () => {
    const [a, b, c] = journalFixture(3);
    const months = byMonth([{ ...a, batchDate: "2026-10-02" }, { ...b, batchDate: "2026-12-01" }, { ...c, batchDate: "2026-10-20" }]);
    expect(months.map((m) => [m.month, m.posts.length])).toEqual([["2026-12", 1], ["2026-10", 2]]);
  });
});

describe("journal article", () => {
  const [full, plain] = journalFixture(2);

  it("shows parts, manual and Instagram only when they were recorded", () => {
    const html = article(full);
    for (const text of ["使用的原廠零件", "94700-00879", "依據的維修手冊", "在 Instagram 看這篇"]) expect(html).toContain(text);
    const without = article({ ...plain, genuineParts: [], manualRef: null, igPermalink: null });
    for (const text of ["使用的原廠零件", "依據的維修手冊", "Instagram"]) expect(without).not.toContain(text);
    expect(article(plain)).toBe(without);
  });

  it("links only to https, and to Instagram only on Instagram", () => {
    expect(instagramUrl({ ...plain, igPermalink: "https://instagram.com.evil.example/p/1" })).toBeNull();
    expect(instagramUrl({ ...plain, igPermalink: "javascript:alert(1)" })).toBeNull();
    expect(manual({ ...plain, manualRef: { title: "手冊", url: "javascript:alert(1)" } })).toEqual({ title: "手冊", url: null });
  });

  it("keeps every photo, in order, whatever the text looks like", () => {
    const text = "## 一\n\n字\n\n## 二\n\n字\n\n## 三\n\n字";
    for (const n of [0, 1, 2, 5, 19]) {
      const photos = Array.from({ length: n }, (_, i) => i);
      for (const body of [text, "只有一段。", ""]) expect(weave(body, photos).flatMap((p) => p.photos)).toEqual(photos);
    }
    expect(weave(text, [1, 2]).at(-1)!.photos).toEqual([]);
    for (const post of journalFixture(12)) {
      const html = article(post);
      expect(html.match(/<img /g)?.length ?? 0).toBe(post.photos.length);
      post.photos.forEach((_, i) => expect(html).toContain(`施工照片 ${i + 1}"`));
    }
  });
});
