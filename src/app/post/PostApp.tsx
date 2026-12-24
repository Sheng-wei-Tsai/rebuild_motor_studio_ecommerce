"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PostItem, PostType } from "@/lib/post/service";
import { Composer } from "./Composer";
import { Review } from "./Review";
import { forgetBatch, newId, savedBatches, type Batch } from "./upload";

export const TYPE_NAME: Record<PostType, string> = { journal: "維修日誌", used: "二手車", new: "新車" };
const TYPES: [PostType, string][] = [
  ["journal", "今天修了什麼"],
  ["used", "店裡要賣的中古車"],
  ["new", "店裡現有的新車"],
];
const STATE_NAME: Record<PostItem["state"], string> = { draft: "草稿", live: "上架中", sold: "已售出", unlisted: "已下架", cancelled: "已取消" };

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) {
    super(message);
  }
}
/** Every answer is either data or a sentence that can be shown as it is. */
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/post${path}`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError("現在沒有網路，資料還在手機裡。", "offline", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string };
  if (!res.ok) throw new ApiError(data.message ?? "網站暫時沒有回應，請稍後再試。", data.error ?? "", res.status);
  return data;
}

type Overview = { instagram: boolean; album: boolean; drafts: PostItem[]; stock: PostItem[] };
type Screen =
  | { at: "loading" }
  | { at: "login"; message?: string }
  | { at: "home" }
  | { at: "compose"; batch: Batch }
  | { at: "review"; item: PostItem; batch?: Batch }
  | { at: "done"; item: PostItem; instagram: boolean };

/** Asia/Taipei date, so a post finished after midnight stays one post. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());

export function PostApp() {
  const [screen, setScreen] = useState<Screen>({ at: "loading" });
  const [data, setData] = useState<Overview | null>(null);
  const [unsent, setUnsent] = useState<Batch[]>([]);
  const top = useRef<HTMLHeadingElement>(null);

  const signedOut = useCallback((message?: string) => setScreen({ at: "login", message }), []);

  const home = useCallback(async () => {
    try {
      const [next, saved] = await Promise.all([api<Overview>(""), savedBatches()]);
      setData(next);
      // A batch whose draft was published or cancelled somewhere else has nothing left to do.
      const open = new Set(next.drafts.map((d) => d.id));
      const kept: Batch[] = [];
      for (const b of saved) {
        const finished = b.draftId && b.photos.every((p) => p.state === "done");
        if (!b.photos.length && !b.text) await forgetBatch(b.id);
        else if (finished && !open.has(b.draftId!)) await forgetBatch(b.id);
        else if (!finished) kept.push(b);
      }
      setUnsent(kept);
      setScreen({ at: "home" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) signedOut();
      else signedOut((error as Error).message);
    }
  }, [signedOut]);

  // The one-time key is after the #, so it is never sent in a request for the page.
  useEffect(() => {
    const enter = async () => {
      const secret = /(?:^#|&)login=([\w-]+)/.exec(location.hash)?.[1];
      if (secret) {
        history.replaceState(null, "", "/post");
        try {
          await api("/login", "POST", { secret, home: matchMedia("(display-mode: standalone)").matches });
        } catch (error) {
          signedOut((error as Error).message);
          return;
        }
      }
      await home();
    };
    void enter();
    // A new link opened while this page is already open changes only the part after the #.
    const link = () => void (location.hash.includes("login=") && enter());
    addEventListener("hashchange", link);
    return () => removeEventListener("hashchange", link);
  }, [home, signedOut]);

  // The phone's back button goes to the first screen instead of leaving the page.
  const go = useCallback((next: Screen) => {
    if (next.at !== "home" && next.at !== "login") history.pushState({ hfd: next.at }, "");
    setScreen(next);
  }, []);
  useEffect(() => {
    const back = () => void home();
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [home]);
  useEffect(() => {
    if (screen.at === "loading") return;
    scrollTo(0, 0);
    if (screen.at !== "home") top.current?.focus({ preventScroll: true });
  }, [screen.at]);

  const leave = () => (history.state?.hfd ? history.back() : void home());

  return (
    <div className="postpage">
      <header className="post-bar">
        {screen.at === "compose" || screen.at === "review" ? <button type="button" className="post-back" onClick={leave}>返回</button> : <Image src="/assets/sign.svg" alt="" width={44} height={37} loading="eager" />}
        <h1 ref={top} tabIndex={-1}>
          {screen.at === "compose" ? TYPE_NAME[screen.batch.type] : screen.at === "review" ? "預覽" : screen.at === "done" ? "完成" : "發文"}
        </h1>
      </header>

      <div className="post-body">
        {screen.at === "loading" && <p role="status">讀取中</p>}
        {screen.at === "login" && <Login message={screen.message} done={home} />}
        {screen.at === "home" && data && (
          <Home
            data={data}
            unsent={unsent}
            start={(type) => go({ at: "compose", batch: { id: newId(), type, day: today(), createdAt: Date.now(), text: "", photos: [] } })}
            resume={(batch) => go({ at: "compose", batch })}
            open={(item) => go({ at: "review", item })}
            reload={home}
            signedOut={signedOut}
          />
        )}
        {screen.at === "compose" && (
          <Composer
            key={screen.batch.id}
            start={screen.batch}
            preview={(item, batch) => setScreen({ at: "review", item, batch })}
            discard={leave}
            signedOut={() => signedOut("這支手機需要重新登入。照片還在手機裡，登入後可以繼續。")}
          />
        )}
        {screen.at === "review" && (
          <Review
            start={screen.item}
            instagram={data?.instagram ?? false}
            edit={screen.batch ? () => setScreen({ at: "compose", batch: screen.batch! }) : undefined}
            published={(item, instagram) => {
              if (screen.batch) void forgetBatch(screen.batch.id);
              setScreen({ at: "done", item, instagram });
            }}
            cancelled={() => {
              if (screen.batch) void forgetBatch(screen.batch.id);
              leave();
            }}
          />
        )}
        {screen.at === "done" && <Done item={screen.item} instagram={screen.instagram} home={leave} />}
      </div>
    </div>
  );
}

function Login({ message, done }: { message?: string; done: () => Promise<void> }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState(message ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="post-login"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await api("/login", "POST", { secret: code.replace(/\D/g, ""), home: matchMedia("(display-mode: standalone)").matches });
          await done();
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <h2>登入這支手機</h2>
      <ol>
        <li>打開 LINE，在官方帳號的聊天室傳「發文」。</li>
        <li>把收到的 8 位數代碼輸入這裡。</li>
      </ol>
      <label className="field">
        代碼
        <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder="1234 5678" maxLength={11} required />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={busy || code.replace(/\D/g, "").length !== 8}>{busy ? "登入中" : "登入"}</button>
      <p className="post-hint">每支手機登入一次就好，平常不用再輸入。</p>
    </form>
  );
}

function Home({ data, unsent, start, resume, open, reload, signedOut }: {
  data: Overview; unsent: Batch[]; start: (t: PostType) => void; resume: (b: Batch) => void; open: (i: PostItem) => void; reload: () => Promise<void>; signedOut: () => void;
}) {
  const [stock, setStock] = useState(data.stock);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [code, setCode] = useState("");
  const attempt = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setNote("");
    try {
      await work();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) signedOut();
      else setNote((error as Error).message);
    }
    setBusy("");
  };
  const change = (item: PostItem, action: string) =>
    attempt(item.id, async () => {
      const { item: next } = await api<{ item: PostItem }>("", "POST", { action, type: item.type, id: item.id });
      setStock((all) => all.map((x) => (x.id === next.id ? next : x)));
      setNote(`「${next.title}」${STATE_NAME[next.state]}，官網已更新。`);
    });

  // A batch still on its way is listed once, where it can be finished.
  const drafts = data.drafts.filter((d) => !unsent.some((b) => b.draftId === d.id));

  return (
    <>
      <ul className="fronts post-types">
        {TYPES.map(([type, about]) => (
          <li key={type}><button type="button" className="front" onClick={() => start(type)}>{TYPE_NAME[type]}<small>{about}</small></button></li>
        ))}
      </ul>
      <p className="post-note" role="status">{note}</p>

      {unsent.length > 0 && (
        <section>
          <h2>還沒傳完</h2>
          <ul className="post-list">
            {unsent.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => resume(b)}>
                  <span><b>{TYPE_NAME[b.type]}</b>{b.text || `${b.photos.length} 張照片`}</span><em>繼續</em>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {drafts.length > 0 && (
        <section>
          <h2>等你確認</h2>
          <ul className="post-list">
            {drafts.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => open(d)}>
                  <Thumb item={d} />
                  <span><b>{TYPE_NAME[d.type]}</b>{d.title || "還沒有標題"}<small>{d.photos.length} 張照片，{d.from}</small></span><em>看預覽</em>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stock.length > 0 && (
        <section>
          <h2>店裡的車</h2>
          <ul className="post-list post-stock">
            {stock.map((v) => (
              <li key={v.id}>
                <Thumb item={v} />
                <span><b>{STATE_NAME[v.state]}</b>{v.title}</span>
                <div>
                  {v.state === "live" && <button type="button" disabled={busy === v.id} onClick={() => change(v, "sold")}>已售出</button>}
                  {v.state === "live" && <button type="button" disabled={busy === v.id} onClick={() => change(v, "unlisted")}>下架</button>}
                  {(v.state === "sold" || v.state === "unlisted") && <button type="button" disabled={busy === v.id} onClick={() => change(v, "published")}>重新上架</button>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.album && (
        <section>
          <h2>共用資料夾</h2>
          <button type="button" className="button button-plain" disabled={busy === "import"} onClick={() => attempt("import", async () => {
            const { message } = await api<{ message: string }>("", "POST", { action: "import" });
            await reload();
            setNote(message);
          })}>{busy === "import" ? "檢查中，最多一分鐘" : "檢查有沒有新照片"}</button>
        </section>
      )}

      <details className="post-more">
        <summary>放到手機主畫面</summary>
        <p><b>iPhone</b>：用 Safari 打開這一頁，按下方的分享，選「加入主畫面」。</p>
        <p><b>Android</b>：用 Chrome 打開這一頁，按右上角選單，選「加到主畫面」。</p>
        <p>iPhone 第一次從主畫面打開時要再登入一次，請先按這裡拿代碼。同事的手機也可以用代碼登入。</p>
        <button type="button" className="button button-plain" disabled={busy === "code"} onClick={() => attempt("code", async () => {
          const r = await api<{ code: string }>("/login", "PUT");
          setCode(r.code);
        })}>產生登入代碼</button>
        {code && <p className="post-code" role="status"><strong className="figures">{code.slice(0, 4)} {code.slice(4)}</strong>15 分鐘內有效，只能用一次。</p>}
      </details>
      <details className="post-more">
        <summary>登出這支手機</summary>
        <button type="button" className="button button-plain" disabled={busy === "out"} onClick={() => attempt("out", async () => {
          await api("/login", "DELETE");
          signedOut();
        })}>登出</button>
      </details>
    </>
  );
}

function Thumb({ item }: { item: PostItem }) {
  // Session photos: next/image would fetch them without this phone's cookie.
  // eslint-disable-next-line @next/next/no-img-element
  return item.photos[0] ? <img src={item.photos[0].src} alt="" width={64} height={64} loading="lazy" /> : <i aria-hidden="true" />;
}

function Done({ item, instagram, home }: { item: PostItem; instagram: boolean; home: () => void }) {
  const [news, setNews] = useState(instagram ? "正在發到 Instagram，通常十幾秒。可以先離開，不影響。" : "");
  useEffect(() => {
    if (!instagram) return;
    let here = true;
    api<{ message: string }>("", "POST", { action: "instagram", type: item.type, id: item.id })
      .then((r) => here && setNews(r.message))
      .catch(() => here && setNews("Instagram 稍後會自動再試，官網不受影響。"));
    return () => {
      here = false;
    };
  }, [instagram, item.id, item.type]);
  return (
    <div className="post-done">
      <h2>已經在官網上了</h2>
      <p>{item.title}</p>
      {news && <p role="status" className="post-news">{news.split(/(https:\/\/\S+)/).map((s, i) => (s.startsWith("https://") ? <a key={i} href={s} target="_blank" rel="noopener noreferrer">打開貼文</a> : s))}</p>}
      <div className="post-actions">
        <a className="button" href={item.path!} target="_blank" rel="noopener noreferrer">打開看看</a>
        <button type="button" className="button button-plain" onClick={home}>再發一篇</button>
      </div>
    </div>
  );
}
