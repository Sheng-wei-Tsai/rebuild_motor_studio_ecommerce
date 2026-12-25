// Posting to Instagram exactly once.
//
// Each article or bike has one row for life (unique kind + ref_id). A worker
// takes the row with a lease, and writes down what it is about to do before it
// does it. The dangerous moment is media_publish: if the answer is lost, the
// post may or may not be up. Such a row stays in step "publishing", and the next
// attempt asks Meta what happened to that container before trying anything else.
//
// The website never waits for this: an article is public before a row exists.

import { deskUrl } from "@/lib/admin/config";
import { InstagramError, type Fetch } from "@/lib/instagram/client";
import { instagramReady, openAccount, type Account } from "@/lib/instagram/account";
import { postContent, type PostContent, type PostKind } from "@/lib/instagram/content";
import { DAILY_POSTS } from "@/lib/instagram/client";
import { listPublishedPosts, recordInstagram } from "@/lib/journal/store";
import { notifyOwners, siteUrl, text, type LineTransport } from "@/lib/line/client";
import { table } from "@/lib/store/table";
import { listVehicles, recordVehicleInstagram } from "@/lib/vehicles/store";

export type InstagramJob = {
  id: string; kind: PostKind; ref_id: string; status: "pending" | "published" | "failed"; step: "new" | "container" | "publishing";
  container_id: string | null; container_at: string | null; media_id: string | null; permalink: string | null;
  attempts: number; next_attempt_at: string; lease_until: string; last_error: string; owner_told: boolean; created_at: string;
};
const jobs = table<InstagramJob>("instagram_posts", [["id"], ["kind", "ref_id"]]);

const LEASE_MS = 5 * 60_000; // longer than any function may run
const BACKOFF_MS = [60_000, 5 * 60_000, 30 * 60_000, 3 * 3_600_000, 12 * 3_600_000];
const WAIT_MS = 6 * 3_600_000;
const GIVE_UP_MS = 3 * 86_400_000;
/** After an unanswered publish, give Meta time to finish before asking. */
const SETTLE_MS = 90_000;
const MAX_ATTEMPTS = BACKOFF_MS.length;

const iso = (ms: number) => new Date(ms).toISOString();
const jobId = (kind: PostKind, refId: string) => `ig:${kind}:${refId}`;

export async function getJob(kind: PostKind, refId: string): Promise<InstagramJob | null> {
  return (await jobs.find({ id: jobId(kind, refId) }))[0] ?? null;
}

/** Puts a post in line. Asking twice changes nothing; asking after a failure tries again. */
export async function requestInstagram(kind: PostKind, refId: string): Promise<void> {
  const id = jobId(kind, refId);
  const past = iso(Date.now() - 1000);
  const fresh = await jobs.insert({
    id, kind, ref_id: refId, status: "pending", step: "new", container_id: null, container_at: null, media_id: null, permalink: null,
    attempts: 0, next_attempt_at: past, lease_until: past, last_error: "", owner_told: false, created_at: iso(Date.now()),
  });
  if (fresh) return;
  // step and container are kept: an earlier attempt may already have posted.
  const [again] = await jobs.update({ id, status: "failed" }, { status: "pending", attempts: 0, next_attempt_at: past, owner_told: false, last_error: "", created_at: iso(Date.now()) });
  if (again) await mirror(again);
}

/** Copies the outcome to the article or bike, where the pages and the console read it. */
async function mirror(job: InstagramJob) {
  const status = job.status;
  if (job.kind === "journal") await recordInstagram(job.ref_id, { igStatus: status, igMediaId: job.media_id, igPermalink: job.permalink });
  else await recordVehicleInstagram(job.ref_id, status, job.permalink);
}

type Deps = { fetch?: Fetch; pause?: (ms: number) => Promise<void> };
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

class LostLease extends Error {}

/** One attempt at one job. Returns the row as it stands afterwards, or null if someone else has it. */
async function attempt(job: InstagramJob, account: Account, deadline: number, deps: Deps): Promise<InstagramJob | null> {
  const lease = iso(Date.now() + LEASE_MS);
  const claimed = await jobs.update(
    { id: job.id, status: "pending", attempts: job.attempts, lease_until: { lt: iso(Date.now()) } },
    { lease_until: lease, attempts: job.attempts + 1 },
  );
  if (!claimed.length) return null;
  let row = claimed[0];
  const save = async (patch: Partial<InstagramJob>) => {
    const [next] = await jobs.update({ id: row.id, lease_until: lease }, patch);
    if (!next) throw new LostLease();
    row = next;
  };
  const { client, userId } = account;

  const done = async (mediaId: string | null, permalink?: string | null) => {
    const link = permalink ?? (mediaId ? await client.permalink(mediaId).catch(() => null) : null);
    await save({ status: "published", media_id: mediaId, permalink: link, last_error: "", lease_until: iso(Date.now()) });
    await mirror(row);
    return row;
  };
  const alreadyUp = async (content: PostContent | null) => {
    if (!content) return null;
    const plain = (s: string) => s.replace(/\s+/g, "").slice(0, 200);
    const since = Date.parse(row.container_at ?? row.created_at) - 60_000;
    const posts = await client.recent(userId);
    return posts.find((p) => plain(p.caption ?? "") === plain(content.caption) && Date.parse(p.timestamp ?? "") >= since) ?? null;
  };

  try {
    const content = await postContent(row.kind, row.ref_id);

    if (row.step === "publishing" && row.container_id) {
      // Unknown outcome from last time. Find out before doing anything.
      const state = await client.containerStatus(row.container_id).catch((e) => {
        if (e instanceof InstagramError && e.remedy === "rebuild") return "ERROR" as const;
        throw e;
      });
      const found = await alreadyUp(content);
      if (found) return await done(found.id, found.permalink);
      if (state === "PUBLISHED") return await done(null);
      if (state === "IN_PROGRESS") throw new InstagramError("retry", "Instagram 還在處理照片，會自動再試。");
      if (state === "FINISHED") await save({ step: "container" });
      else await save({ step: "new", container_id: null });
    }
    if (!content) throw new InstagramError("stop", "內容已不是公開狀態，所以沒有發到 Instagram。");

    if (row.step === "new" || !row.container_id) {
      if ((await client.usedToday(userId).catch(() => 0)) >= DAILY_POSTS) throw new InstagramError("wait", "今天的 Instagram 發文數量已達上限，會自動改天再發。");
      const url = (id: string) => `${siteUrl()}/ig-photo/${id}.jpg`;
      let container: string;
      if (content.photos.length === 1) {
        container = await client.createImage(userId, { url: url(content.photos[0].id), alt: content.photos[0].alt, caption: content.caption });
      } else {
        const children: string[] = [];
        for (let i = 0; i < content.photos.length; i += 5)
          children.push(...(await Promise.all(content.photos.slice(i, i + 5).map((p) => client.createImage(userId, { url: url(p.id), alt: p.alt })))));
        container = await client.createCarousel(userId, children, content.caption);
      }
      await save({ step: "container", container_id: container, container_at: iso(Date.now()) });
    }

    // Photos are usually ready in a few seconds. If not, a later run carries on from here.
    for (let wait = 1500; ; wait = Math.min(wait * 2, 10_000)) {
      const state = await client.containerStatus(row.container_id!);
      if (state === "FINISHED") break;
      if (state === "PUBLISHED") return await done((await alreadyUp(content))?.id ?? null);
      if (state !== "IN_PROGRESS") throw new InstagramError("rebuild", "Instagram 要求重新上傳照片，會自動再試。");
      if (Date.now() + wait > deadline) throw new InstagramError("retry", "Instagram 還在處理照片，會自動再試。");
      await (deps.pause ?? sleep)(wait);
    }

    // Taken off the site while we were preparing? Then it should not go out either.
    if (!(await postContent(row.kind, row.ref_id))) throw new InstagramError("stop", "內容已不是公開狀態，所以沒有發到 Instagram。");
    await save({ step: "publishing" });
    return await done(await client.publish(userId, row.container_id!));
  } catch (error) {
    if (error instanceof LostLease) return null;
    const e = error instanceof InstagramError ? error : new InstagramError("retry", "發到 Instagram 時發生問題，會自動再試。");
    if (!(error instanceof InstagramError)) console.error("instagram attempt failed:", error instanceof Error ? error.name : "error");
    return await settle(row, e, save);
  }
}

async function settle(row: InstagramJob, error: InstagramError, save: (p: Partial<InstagramJob>) => Promise<void>): Promise<InstagramJob | null> {
  const old = Date.now() - Date.parse(row.created_at) > GIVE_UP_MS;
  const over = error.remedy === "stop" || old || (error.remedy !== "wait" && row.attempts >= MAX_ATTEMPTS);
  const patch: Partial<InstagramJob> = { last_error: error.message.slice(0, 200), lease_until: iso(Date.now()) };
  if (over) patch.status = "failed";
  else if (error.remedy === "wait") Object.assign(patch, { attempts: row.attempts - 1, next_attempt_at: iso(Date.now() + WAIT_MS) });
  else patch.next_attempt_at = iso(Date.now() + Math.max(BACKOFF_MS[row.attempts - 1] ?? WAIT_MS, row.step === "publishing" ? SETTLE_MS : 0));
  // Before "publishing" nothing can be visible, so starting over is safe.
  if (error.remedy === "rebuild" && row.step !== "publishing") Object.assign(patch, { step: "new", container_id: null });
  try {
    let now = row;
    await save(patch);
    [now] = await jobs.find({ id: row.id });
    if (over) await mirror(now);
    return now;
  } catch (e) {
    if (e instanceof LostLease) return null;
    throw e;
  }
}

/**
 * Works through what is due. `only` runs one post now, for the owner who is
 * waiting for an answer; `tell` sends failures to LINE (once per failure).
 */
export async function runInstagram(options: { budgetMs: number; only?: { kind: PostKind; id: string }; tell?: boolean; transport?: LineTransport } & Deps): Promise<InstagramJob[]> {
  if (!instagramReady()) return [];
  const deadline = Date.now() + options.budgetMs;
  const due = options.only
    ? await jobs.find({ id: jobId(options.only.kind, options.only.id), status: "pending", next_attempt_at: { lt: iso(Date.now()) } })
    : await jobs.find({ status: "pending", next_attempt_at: { lt: iso(Date.now()) } }, { order: "next_attempt_at", limit: 10 });
  const out: InstagramJob[] = [];
  if (due.length) {
    let account: Account | null = null;
    let problem: InstagramError | null = null;
    try {
      account = await openAccount(options.fetch);
    } catch (error) {
      problem = error instanceof InstagramError ? error : new InstagramError("retry", "連不上 Instagram，會自動再試。");
    }
    for (const job of due) {
      if (Date.now() > deadline - 3000) break;
      let row: InstagramJob | null = null;
      if (account) row = await attempt(job, account, deadline, options);
      else if (problem) {
        const lease = iso(Date.now() + LEASE_MS);
        const [mine] = await jobs.update({ id: job.id, status: "pending", attempts: job.attempts, lease_until: { lt: iso(Date.now()) } }, { lease_until: lease, attempts: job.attempts + 1 });
        if (mine) row = await settle(mine, problem, async (patch) => {
          if (!(await jobs.update({ id: job.id, lease_until: lease }, patch)).length) throw new LostLease();
        });
      }
      if (row) out.push(row);
    }
  }
  if (options.tell) await tellFailures(options.transport);
  return out;
}

async function tellFailures(transport?: LineTransport) {
  for (const job of await jobs.find({ status: "failed", owner_told: false }, { limit: 5 })) {
    const [mine] = await jobs.update({ id: job.id, owner_told: false }, { owner_told: true });
    if (!mine) continue;
    const page = job.kind === "journal" ? "/admin/journal?draft=" : "/admin/vehicles?id=";
    const sent = await notifyOwners([text(`⚠️ 有一篇沒有發到 Instagram。\n原因：${job.last_error}\n官網不受影響。要再試一次，請到：\n${deskUrl()}${page}${encodeURIComponent(job.ref_id)}`)], transport);
    if (!sent) await jobs.update({ id: job.id }, { owner_told: false });
  }
}

/** The person who tapped has already been told in the reply. */
export async function markTold(job: InstagramJob) {
  await jobs.update({ id: job.id }, { owner_told: true });
}

/** Catches posts whose request was lost between publishing and queueing, and links that were not ready. */
export async function tidyInstagram(fetchImpl?: Fetch) {
  if (!instagramReady()) return;
  const recent = (at: string | null) => at !== null && Date.now() - Date.parse(at) < GIVE_UP_MS;
  for (const d of await listPublishedPosts()) if (d.igStatus === "pending" && recent(d.publishedAt)) await requestInstagram("journal", d.id);
  for (const v of await listVehicles(["published"])) if (v.igStatus === "pending" && recent(v.publishedAt)) await requestInstagram("vehicle", v.id);
  const bare = (await jobs.find({ status: "published", permalink: null, media_id: { not: null } }, { limit: 10 }));
  if (!bare.length) return;
  const account = await openAccount(fetchImpl).catch(() => null);
  for (const job of bare) {
    const permalink = await account?.client.permalink(job.media_id!).catch(() => null);
    if (!permalink) continue;
    const [row] = await jobs.update({ id: job.id }, { permalink });
    if (row) await mirror(row);
  }
}

/** One sentence for the owner about how a post stands. */
export function instagramNews(job: InstagramJob | null | undefined): string {
  if (!job) return "📣 IG 已排入發布，稍後會自動完成。";
  if (job.status === "published") return `📣 IG 已發布${job.permalink ? `：\n${job.permalink}` : "。"}`;
  if (job.status === "failed") return `⚠️ IG 沒有發成功：${job.last_error}\n官網不受影響。`;
  return `📣 IG 還沒完成：${job.last_error || "處理中，會自動完成。"}`;
}
