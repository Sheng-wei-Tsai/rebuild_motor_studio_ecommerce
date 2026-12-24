// Asks the official sites whether a document we cite has changed.
//
// Polite by design: robots.txt first, one request at a time per site with a
// pause between, a generic client name, no referrer, nothing about the shop.
// It only ever writes "changed / not changed". It cannot touch a stored value.

import { createHash } from "node:crypto";
import type { SeenState } from "./store";
import type { CheckResult, Fingerprint, Source, SourceState } from "./types";

export const USER_AGENT = "Mozilla/5.0 (compatible; manual-source-check/1.0)";
const ROBOT = "manual-source-check";
const MAX_FILE = 40_000_000;
const MAX_PAGE = 6_000_000;
const TIMEOUT = 15_000;

export type CheckOptions = {
  fetchImpl?: typeof fetch;
  /** Sources taken per site in one run, so a large site cannot crowd out the rest. */
  perSite?: number;
  /** Pause between two requests to the same site. */
  pauseMs?: number;
  /** No new request starts after this long. The rest go first next time. */
  budgetMs?: number;
  now?: () => number;
};

const EMPTY: Fingerprint = { etag: null, lastModified: null, length: null, sha256: null };
const sha = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// robots.txt (RFC 9309: longest rule wins, allow wins a tie)
// ---------------------------------------------------------------------------

export type Robots = { allows(path: string): boolean; delayMs: number };

export function parseRobots(body: string): Robots {
  const groups: { agents: string[]; rules: [boolean, string][]; delay: number }[] = [];
  let open = false;
  for (const raw of body.split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(raw);
    if (!m) continue;
    const [key, value] = [m[1].toLowerCase(), m[2].trim()];
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [], delay: 0 });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else if (groups.length) {
      open = false;
      if ((key === "allow" || key === "disallow") && value) groups.at(-1)!.rules.push([key === "allow", value]);
      if (key === "crawl-delay" && Number(value) > 0) groups.at(-1)!.delay = Number(value) * 1000;
    }
  }
  const mine = groups.filter((g) => g.agents.includes(ROBOT));
  const used = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  const rules = used.flatMap((g) => g.rules);
  const match = (rule: string, path: string) =>
    new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$(?!$)/g, "\\$")}`).test(path);
  return {
    delayMs: Math.max(0, ...used.map((g) => g.delay)),
    allows(path) {
      const hit = rules.filter(([, rule]) => match(rule, path)).sort((a, b) => b[1].length - a[1].length || Number(b[0]) - Number(a[0]))[0];
      return hit ? hit[0] : true;
    },
  };
}

// ---------------------------------------------------------------------------
// One source
// ---------------------------------------------------------------------------

const headers = { "user-agent": USER_AGENT, accept: "*/*" };

const validators = (res: Response): Omit<Fingerprint, "sha256"> => ({
  etag: res.headers.get("etag")?.replace(/^W\//, "") ?? null,
  lastModified: res.headers.get("last-modified"),
  length: Number(res.headers.get("content-length")) || null,
});

/** True only when the server gives enough to be sure nothing moved. */
export function sameValidators(a: Fingerprint, b: Omit<Fingerprint, "sha256">): boolean {
  if (a.etag && b.etag) return a.etag.replace(/^W\//, "") === b.etag;
  return Boolean(a.lastModified && b.lastModified && a.length && b.length) && a.lastModified === b.lastModified && a.length === b.length;
}

async function read(res: Response, max: number): Promise<Uint8Array | null> {
  if (Number(res.headers.get("content-length")) > max) {
    await res.body?.cancel();
    return null;
  }
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

/** The watched part of a page: matching links, or matching text without the markup. */
export function watched(html: string, mode: "links" | "text", watch: string): string[] {
  const re = new RegExp(watch, "gi");
  if (mode === "links") {
    const links = [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
    return [...new Set(links.filter((l) => l.match(re)))].sort();
  }
  const plain = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  return [...new Set(plain.match(re) ?? [])].sort();
}

export type Looked = { result: CheckResult; seen: Fingerprint | null };

const failed = (status: number): Looked => ({ result: status === 404 || status === 410 ? "missing" : "unreachable", seen: null });

/** Compares one source with `known`. An empty `known` means "learn it now". */
export async function lookAt(source: Source, known: Fingerprint, fetchImpl: typeof fetch, pause: () => Promise<void> = async () => {}): Promise<Looked> {
  const { check, url } = source;
  if (check.mode === "none") return { result: "ok", seen: null };
  const ask = (method: string) => fetchImpl(url, { method, headers, redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
  const fresh = !known.etag && !known.lastModified && !known.length && !known.sha256;

  if (check.mode !== "file") {
    const res = await ask("GET");
    if (!res.ok) return failed(res.status);
    const body = await read(res, MAX_PAGE);
    if (!body) return { result: "unreachable", seen: null };
    const parts = watched(new TextDecoder().decode(body), check.mode, check.watch);
    // Nothing matched: the page was rebuilt or did not load. A person has to look.
    if (parts.length === 0) return { result: "missing", seen: null };
    const seen = { ...EMPTY, length: parts.length, sha256: sha(parts.join("\n")) };
    return { result: !known.sha256 || known.sha256 === seen.sha256 ? "ok" : "changed", seen };
  }

  const isPage = (res: Response) => /text\/html/i.test(res.headers.get("content-type") ?? "");
  const head = await ask("HEAD");
  if (head.ok) {
    // A document address that answers with a web page is a dead link.
    if (isPage(head)) return { result: "missing", seen: null };
    const now = validators(head);
    if (sameValidators(known, now)) return { result: "ok", seen: { ...now, sha256: known.sha256 } };
  } else if (head.status !== 405 && head.status !== 501) return failed(head.status);

  await pause();
  const res = await ask("GET");
  if (!res.ok) return failed(res.status);
  if (isPage(res)) return { result: "missing", seen: null };
  const now = validators(res);
  const body = await read(res, MAX_FILE);
  if (!body) return { result: fresh ? "ok" : "changed", seen: { ...now, sha256: null } };
  const seen = { ...now, length: body.length, sha256: sha(body) };
  return { result: fresh || (known.sha256 ? known.sha256 === seen.sha256 : false) ? "ok" : "changed", seen };
}

// ---------------------------------------------------------------------------
// A run
// ---------------------------------------------------------------------------

/** What the source must still look like: the last version a person accepted, or the one in the data files. */
export function knownFor(source: Source, state?: SourceState): Fingerprint {
  return state?.accepted && state.acceptedAt && state.acceptedAt.slice(0, 10) >= source.lastChecked ? state.accepted : source.baseline;
}

export type RunSummary = { checked: number; changed: string[]; missing: string[]; unreachable: string[]; blocked: string[]; left: number };

export async function checkSources(sources: Source[], states: SourceState[], save: (rows: SeenState[]) => Promise<void>, options: CheckOptions = {}): Promise<RunSummary> {
  const { fetchImpl = fetch, perSite = 30, pauseMs = 1000, budgetMs = 40_000, now = Date.now } = options;
  const started = now();
  const byId = new Map(states.map((s) => [s.id, s]));
  const due = sources
    .filter((s) => s.check.mode !== "none" && s.access === "public")
    .sort((a, b) => (byId.get(a.id)?.checkedAt ?? "").localeCompare(byId.get(b.id)?.checkedAt ?? ""));
  const hosts = new Map<string, Source[]>();
  for (const s of due) {
    const { origin } = new URL(s.url);
    const list = hosts.get(origin) ?? [];
    if (list.length < perSite) hosts.set(origin, [...list, s]);
  }
  const summary: RunSummary = { checked: 0, changed: [], missing: [], unreachable: [], blocked: [], left: 0 };

  await Promise.all([...hosts].map(async ([origin, list]) => {
    let robots: Robots | null = null;
    try {
      const res = await fetchImpl(`${origin}/robots.txt`, { headers, redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
      // No robots.txt means no rules. A server error means we do not know, so we stay away.
      if (res.ok) robots = parseRobots(new TextDecoder().decode((await read(res, 500_000)) ?? new Uint8Array()));
      else if (res.status < 500) robots = parseRobots("");
    } catch { /* stays null */ }
    const pause = () => wait(Math.min(Math.max(pauseMs, robots?.delayMs ?? 0), 10_000));

    for (const source of list) {
      if (now() - started > budgetMs) {
        summary.left += 1;
        continue;
      }
      const state = byId.get(source.id);
      const known = knownFor(source, state);
      let looked: Looked;
      const { pathname, search } = new URL(source.url);
      if (!robots) looked = { result: "unreachable", seen: null };
      else if (!robots.allows(pathname + search)) looked = { result: "blocked", seen: null };
      else {
        await pause();
        looked = await lookAt(source, known, fetchImpl, pause).catch((): Looked => ({ result: "unreachable", seen: null }));
      }
      await save([{ id: source.id, ...looked }]);
      summary.checked += 1;
      if (looked.result !== "ok") summary[looked.result].push(source.id);
    }
  }));
  return summary;
}
