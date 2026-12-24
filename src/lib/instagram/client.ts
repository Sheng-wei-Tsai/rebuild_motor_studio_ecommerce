// Instagram API with Instagram Login (graph.instagram.com). Checked 2026-12-24:
//   https://developers.facebook.com/documentation/instagram-platform/content-publishing
//   https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/error-codes
//
// This file only talks to Meta. When and how often is decided in queue.ts.

export const GRAPH_VERSION = "v27.0";
/** The guide says 100 posts a day in one place and 50 in another, and the quota endpoint says 50. */
export const DAILY_POSTS = 50;
export const CAROUSEL_MAX = 20;
export const CAPTION_MAX = 2200;
export const HASHTAG_MAX = 30;

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * What to do about a failure:
 *   retry   the same step again later
 *   rebuild throw the container away and make a new one
 *   wait    the account's daily limit; come back in hours
 *   stop    only a person can fix it
 */
export type Remedy = "retry" | "rebuild" | "wait" | "stop";

export class InstagramError extends Error {
  constructor(
    public readonly remedy: Remedy,
    /** Shown to the owner. */
    message: string,
    public readonly code = 0,
    /** The request may have gone through even though no answer came back. */
    public readonly unsure = false,
  ) {
    super(message);
    this.name = "InstagramError";
  }
}

type ErrorBody = { error?: { code?: number; error_subcode?: number; is_transient?: boolean } };

export function readError(status: number, body: ErrorBody | null): InstagramError {
  const code = body?.error?.code ?? 0;
  const sub = body?.error?.error_subcode ?? 0;
  const make = (remedy: Remedy, message: string) => new InstagramError(remedy, message, sub || code || status);
  if (code === 190 || code === 102 || status === 401) return make("stop", "Instagram 權杖已失效，請重新產生權杖。");
  if (code === 10 || code === 200 || status === 403) return make("stop", "Instagram 權限不足，請確認權杖有「內容發佈」權限。");
  if (sub === 2207042) return make("wait", "今天的 Instagram 發文數量已達上限，會自動改天再發。");
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) return make("wait", "Instagram 暫時限制了連線次數，會自動再試。");
  if (sub === 2207051) return make("stop", "Instagram 暫時限制這個帳號發文，請先打開 Instagram App 查看通知。");
  if (sub === 2207050) return make("stop", "Instagram 帳號被限制或需要驗證，請打開 Instagram App 完成要求的步驟。");
  if (sub === 2207027) return make("retry", "Instagram 還在處理照片，會自動再試。");
  if ([2207006, 2207008, 2207020, 2207032, 2207053].includes(sub)) return make("rebuild", "Instagram 要求重新上傳照片，會自動再試。");
  if (sub === 2207003 || sub === 2207052) return make("retry", "Instagram 抓不到官網的照片，會自動再試。");
  if (sub === 2207004 || sub === 2207005 || sub === 2207009) return make("stop", "Instagram 不接受這張照片的格式或比例。");
  if (sub === 2207010) return make("stop", "Instagram 文案太長，請在後台縮短後再試。");
  if (body?.error?.is_transient || code === 1 || code === 2 || code === -1 || code === -2 || status >= 500) return make("retry", "Instagram 暫時沒有回應，會自動再試。");
  return make("stop", `Instagram 拒絕了這篇貼文（代碼 ${sub || code || status}）。`);
}

/** The real host, or a mock on this computer. Nothing else is accepted. */
export function graphBase(): string {
  const local = process.env.INSTAGRAM_GRAPH_BASE ?? "";
  return /^http:\/\/127\.0\.0\.1:\d+$/.test(local) ? local : "https://graph.instagram.com";
}

export class InstagramClient {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  private async call<T>(method: "GET" | "POST", path: string, params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams(params);
    const url = `${graphBase()}/${GRAPH_VERSION}/${path}${method === "GET" && query.size ? `?${query}` : ""}`;
    let res: Response;
    try {
      // The token goes in the header, never in an address that could be logged.
      res = await this.fetchImpl(url, {
        method,
        headers: { authorization: `Bearer ${this.token}`, ...(method === "POST" ? { "content-type": "application/json" } : {}) },
        body: method === "POST" ? JSON.stringify(params) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new InstagramError("retry", "連不上 Instagram，會自動再試。", 0, true);
    }
    const body = (await res.json().catch(() => null)) as (T & ErrorBody) | null;
    if (res.ok && body && !body.error) return body;
    if (res.ok) throw new InstagramError("retry", "Instagram 的回應不完整，會自動再試。", 0, true);
    const error = readError(res.status, body);
    if (res.status >= 500) throw new InstagramError(error.remedy, error.message, error.code, true);
    throw error;
  }

  async me(): Promise<{ userId: string; username: string }> {
    type Me = { user_id?: string | number; username?: string };
    const body = await this.call<Me & { data?: Me[] }>("GET", "me", { fields: "user_id,username" });
    const me = body.data?.[0] ?? body;
    if (!me.user_id) throw new InstagramError("stop", "這個權杖讀不到 Instagram 專業帳號，請確認帳號類型。");
    return { userId: String(me.user_id), username: me.username ?? "" };
  }

  async usedToday(userId: string): Promise<number> {
    type Usage = { quota_usage?: number };
    const body = await this.call<Usage & { data?: Usage[] }>("GET", `${userId}/content_publishing_limit`, { fields: "quota_usage" });
    return (body.data?.[0] ?? body).quota_usage ?? 0;
  }

  async createImage(userId: string, input: { url: string; alt: string; caption?: string }): Promise<string> {
    const { id } = await this.call<{ id: string }>("POST", `${userId}/media`, {
      image_url: input.url,
      alt_text: input.alt.slice(0, 1000),
      ...(input.caption === undefined ? { is_carousel_item: "true" } : { caption: input.caption }),
    });
    return id;
  }

  async createCarousel(userId: string, children: string[], caption: string): Promise<string> {
    return (await this.call<{ id: string }>("POST", `${userId}/media`, { media_type: "CAROUSEL", children: children.join(","), caption })).id;
  }

  async containerStatus(id: string): Promise<"EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED"> {
    return (await this.call<{ status_code: "FINISHED" }>("GET", id, { fields: "status_code" })).status_code;
  }

  async publish(userId: string, containerId: string): Promise<string> {
    return (await this.call<{ id: string }>("POST", `${userId}/media_publish`, { creation_id: containerId })).id;
  }

  async permalink(mediaId: string): Promise<string | null> {
    return (await this.call<{ permalink?: string }>("GET", mediaId, { fields: "permalink" })).permalink ?? null;
  }

  async recent(userId: string): Promise<{ id: string; caption?: string; permalink?: string; timestamp?: string }[]> {
    return (await this.call<{ data?: { id: string }[] }>("GET", `${userId}/media`, { fields: "id,caption,permalink,timestamp", limit: "25" })).data ?? [];
  }

  /** Another 60 days. Only works on a token that is at least a day old and still valid. */
  async refresh(): Promise<{ token: string; expiresIn: number }> {
    let res: Response;
    try {
      // Meta documents this call with the token in the query only.
      const query = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: this.token });
      res = await this.fetchImpl(`${graphBase()}/refresh_access_token?${query}`, { method: "GET", redirect: "error", signal: AbortSignal.timeout(15_000) });
    } catch {
      throw new InstagramError("retry", "連不上 Instagram，會自動再試。", 0, true);
    }
    const body = (await res.json().catch(() => null)) as ({ access_token?: string; expires_in?: number } & ErrorBody) | null;
    if (!res.ok || !body?.access_token) throw readError(res.status, body);
    return { token: body.access_token, expiresIn: body.expires_in ?? 0 };
  }
}
