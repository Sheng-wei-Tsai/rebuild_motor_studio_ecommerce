import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkSources, knownFor, lookAt, parseRobots, sameValidators, USER_AGENT, watched } from "@/lib/manuals/check";
import { memoryManualStore, resetMemoryManuals } from "@/lib/manuals/store";
import type { Fingerprint, Source } from "@/lib/manuals/types";

const none: Fingerprint = { etag: null, lastModified: null, length: null, sha256: null };
const source = (id: string, patch: Partial<Source> = {}): Source => ({
  id, brand: "sym", kind: "owner", title: id, publisher: "p", url: `https://a.test/${id}.pdf`, edition: null, language: "zh-TW",
  access: "public", lastChecked: "2026-01-01", check: { mode: "file" }, baseline: none, ...patch,
});

/** A tiny web: path -> body, validators, status. */
function web(pages: Record<string, { body?: string; etag?: string; status?: number; type?: string }>) {
  const calls: { method: string; url: string; headers: Record<string, string> }[] = [];
  const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ method: init?.method ?? "GET", url, headers: init?.headers as Record<string, string> });
    const page = pages[url] ?? { status: 404 };
    const body = page.body ?? "";
    return new Response(init?.method === "HEAD" ? null : body, {
      status: page.status ?? 200,
      headers: { "content-type": page.type ?? "application/pdf", "content-length": String(body.length), ...(page.etag ? { etag: page.etag } : {}) },
    });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl, pages };
}
const robots = (body: string) => ({ "https://a.test/robots.txt": { body, type: "text/plain" } });
const learn = async (s: Source, w: ReturnType<typeof web>) => (await lookAt(s, none, w.fetchImpl)).seen!;

describe("robots.txt", () => {
  it("uses the longest matching rule of our group, or of everyone's", () => {
    const r = parseRobots("User-agent: *\nDisallow: /private/\nAllow: /private/open/\nDisallow: /*.php$\nCrawl-delay: 3\n");
    expect([r.allows("/a.pdf"), r.allows("/private/a"), r.allows("/private/open/a"), r.allows("/x.php"), r.allows("/x.php?a=1")]).toEqual([true, false, true, false, true]);
    expect(r.delayMs).toBe(3000);
    expect(parseRobots("User-agent: other\nDisallow: /\n").allows("/a")).toBe(true);
    expect(parseRobots("User-agent: *\nDisallow:\n\nUser-agent: manual-source-check\nDisallow: /\n").allows("/a")).toBe(false);
  });
});

describe("one source", () => {
  const s = source("m");
  it("trusts matching validators without downloading", async () => {
    const w = web({ [s.url]: { body: "one", etag: '"1"' } });
    const known = await learn(s, w);
    w.calls.length = 0;
    expect((await lookAt(s, known, w.fetchImpl)).result).toBe("ok");
    expect(w.calls.map((c) => c.method)).toEqual(["HEAD"]);
  });
  it("compares the content when the validators moved", async () => {
    const w = web({ [s.url]: { body: "one", etag: '"1"' } });
    const known = await learn(s, w);
    w.pages[s.url] = { body: "one", etag: '"2"' };
    expect((await lookAt(s, known, w.fetchImpl)).result).toBe("ok");
    w.pages[s.url] = { body: "two", etag: '"2"' };
    expect((await lookAt(s, known, w.fetchImpl)).result).toBe("changed");
  });
  it("calls a dead or replaced link missing, and a refusal unreachable", async () => {
    const known = { ...none, sha256: "x" };
    const result = async (page: { status?: number; type?: string }) => (await lookAt(s, known, web({ [s.url]: page }).fetchImpl)).result;
    expect(await result({ status: 404 })).toBe("missing");
    expect(await result({ type: "text/html; charset=UTF-8" })).toBe("missing");
    expect(await result({ status: 403 })).toBe("unreachable");
    expect(await result({ status: 503 })).toBe("unreachable");
  });
  it("watches only the listed links or text of a page", async () => {
    const page = source("index", { url: "https://a.test/manuals", check: { mode: "links", watch: "\\.pdf" } });
    const html = (list: string, noise: string) => ({ type: "text/html", body: `<a href="/home?${noise}">x</a>${list.split(" ").map((f) => `<a href="${f}">m</a>`).join("")}` });
    const w = web({ [page.url]: html("a.pdf b.pdf", "1") });
    const known = await learn(page, w);
    w.pages[page.url] = html("b.pdf a.pdf", "2");
    expect((await lookAt(page, known, w.fetchImpl)).result).toBe("ok");
    w.pages[page.url] = html("a.pdf b.pdf c.pdf", "2");
    expect((await lookAt(page, known, w.fetchImpl)).result).toBe("changed");
    w.pages[page.url] = html("nothing", "2");
    expect((await lookAt(page, known, w.fetchImpl)).result).toBe("missing");
    expect(watched("<script>2026/01/01 假 案</script><b>2026/09/01</b> 螺絲 瑕疵案", "text", "20\\d\\d/\\d\\d/\\d\\d\\s.{2,20}?案")).toEqual(["2026/09/01 螺絲 瑕疵案"]);
  });
  it("is not fooled by missing validators", () => {
    expect(sameValidators(none, { etag: null, lastModified: null, length: null })).toBe(false);
    expect(sameValidators({ ...none, length: 5 }, { etag: null, lastModified: null, length: 5 })).toBe(false);
  });
});

describe("a run", () => {
  const store = memoryManualStore();
  beforeEach(() => resetMemoryManuals());
  const run = async (sources: Source[], w: ReturnType<typeof web>, options = {}) =>
    checkSources(sources, await store.states(), (rows) => store.saveChecks(rows), { fetchImpl: w.fetchImpl, pauseMs: 0, ...options });
  const state = async (id: string) => (await store.states()).find((s) => s.id === id)!;

  it("flags a change, keeps the flag until a named technician confirms, and touches no value", async () => {
    const s = source("m");
    const w = web({ ...robots(""), [s.url]: { body: "one" } });
    expect((await run([s], w)).changed).toEqual([]);
    w.pages[s.url] = { body: "two" };
    expect((await run([s], w)).changed).toEqual(["m"]);
    const seen = (await state("m")).changedAt;
    expect(seen).toBeTruthy();
    await run([s], w);
    expect((await state("m")).changedAt).toBe(seen);
    w.pages[s.url] = { body: "one" }; // even if the factory puts the old file back
    await run([s], w);
    expect((await state("m")).changedAt).toBe(seen);
    expect(await store.confirm({ id: "m", changedAt: seen, by: "王師傅", outcome: "still_valid", note: "" })).toBe("ok");
    expect(await state("m")).toMatchObject({ changedAt: null, confirmedBy: "王師傅", outcome: "still_valid" });
    expect((await run([s], w)).changed).toEqual([]);
  });

  it("asks politely: robots first, generic name, never a paid, dealer or skipped page", async () => {
    const list = [source("open"), source("closed", { url: "https://a.test/private/x.pdf" }), source("paid", { access: "purchase" }), source("dealer", { access: "dealer" }), source("hand", { check: { mode: "none", why: "x" } })];
    const w = web({ ...robots("User-agent: *\nDisallow: /private/"), "https://a.test/open.pdf": { body: "one" }, "https://a.test/private/x.pdf": { body: "one" } });
    const result = await run(list, w);
    expect(result).toMatchObject({ checked: 2, blocked: ["closed"] });
    expect(w.calls[0].url).toBe("https://a.test/robots.txt");
    expect(new Set(w.calls.map((c) => c.url))).toEqual(new Set(["https://a.test/robots.txt", "https://a.test/open.pdf"]));
    for (const c of w.calls) expect(c.headers).toEqual({ "user-agent": USER_AGENT, accept: "*/*" });
    expect(USER_AGENT).not.toMatch(/haofada|hfd|好發達|@|http/i);
  });

  it("keeps to one request at a time per site", async () => {
    let active = 0;
    let most = 0;
    const fetchImpl = (async () => {
      most = Math.max(most, ++active);
      await new Promise((r) => setTimeout(r, 2));
      active -= 1;
      return new Response("x", { headers: { "content-type": "application/pdf" } });
    }) as unknown as typeof fetch;
    await checkSources([1, 2, 3, 4].map((n) => source(`s-${n}`)), [], (rows) => store.saveChecks(rows), { fetchImpl, pauseMs: 0 });
    expect(most).toBe(1);
  });

  it("stays away when robots.txt cannot be read, and does not call that a change", async () => {
    const s = source("m");
    const w = web({ "https://a.test/robots.txt": { status: 500 }, [s.url]: { body: "one" } });
    expect(await run([s], w)).toMatchObject({ unreachable: ["m"], changed: [], missing: [] });
    expect((await state("m")).changedAt).toBeNull();
    expect(w.calls).toHaveLength(1);
  });

  it("takes the longest unchecked first and stops when its time is up", async () => {
    const list = ["s-a", "s-b", "s-c"].map((id) => source(id));
    const w = web({ ...robots(""), ...Object.fromEntries(list.map((s) => [s.url, { body: "x" }])) });
    await run([list[0]], w);
    await run(list, w, { perSite: 2 });
    expect((await store.states()).map((s) => s.id).sort()).toEqual(["s-a", "s-b", "s-c"]);
    let t = 0;
    expect(await run(list, w, { budgetMs: 10, now: () => (t += 6) })).toMatchObject({ checked: 1, left: 2 });
  });

  it("goes back to the data files once they were re-read after the last confirmation", () => {
    const accepted = { ...none, sha256: "accepted" };
    const st = { id: "m", accepted, acceptedAt: "2026-02-01T00:00:00Z" } as never;
    const baseline = { ...none, sha256: "file" };
    expect(knownFor(source("m", { baseline, lastChecked: "2026-01-01" }), st)).toBe(accepted);
    expect(knownFor(source("m", { baseline, lastChecked: "2026-03-01" }), st)).toBe(baseline);
    expect(knownFor(source("m", { baseline }))).toBe(baseline);
  });
});
