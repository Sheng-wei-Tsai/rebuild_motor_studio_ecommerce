"use client";

import { englishDestinations, legacyBlock, profileDescription } from "@/lib/marketing/discovery";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SignIn } from "@/components/admin/SignIn";
import { signOut } from "@/components/admin/api";
import type { MarketingSummary } from "@/lib/marketing/event-store";
import type { GoogleReviews } from "@/lib/marketing/google-reviews";
import type { ReviewReply } from "@/lib/marketing/review-reply";
import { CHANNEL_LABELS, EVENTS, EVENT_LABELS, buildUtmUrl, type Channel } from "@/lib/marketing/utm";
import "../journal/journal-admin.css";
import "./marketing-admin.css";

type Mode = "passkey" | "demo";
type Data = {
  mode: Mode;
  config: { placeId: boolean; apiKey: boolean; reviewUrl: boolean };
  google: GoogleReviews;
  events: MarketingSummary | null;
};
type Load = { state: "loading" } | { state: "error" } | { state: "login" } | { state: "ready"; data: Data };

const PAGES = [
  ["/booking", "電話預約"],
  ...englishDestinations,
  ["/check", "車況快篩"],
  ["/care?item=maintenance", "行事曆：下次保養"],
  ["/care?item=emission-test", "行事曆：排氣定檢"],
  ["/guide", "保養指南"],
  ["/journal", "維修日誌"],
] as const;
const LINK_CHANNELS: Channel[] = ["google_maps", "ig", "threads", "line", "google_search"];

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState<{ value: string; ok: boolean } | null>(null);
  const shown = done?.value === value ? done : null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone({ value, ok: true });
    } catch {
      setDone({ value, ok: false });
    }
  }
  return (
    <>
      <button type="button" className="primary" disabled={!value.trim()} onClick={copy}>
        {shown?.ok ? "已複製 ✓" : label}
      </button>
      <span className="mk-sr" aria-live="polite">
        {shown ? (shown.ok ? "已複製到剪貼簿" : "無法自動複製，請手動選取文字") : ""}
      </span>
      {shown && !shown.ok ? <small>無法自動複製，請手動選取文字。</small> : null}
    </>
  );
}

/** A QR of the chosen link, to print on the handover slip. Made in this browser. */
function QrButton({ value }: { value: string }) {
  const [made, setMade] = useState<{ value: string; image: string } | null>(null);
  const [failed, setFailed] = useState(false);
  async function make() {
    try {
      const { default: QRCode } = await import("qrcode");
      setMade({ value, image: await QRCode.toDataURL(value, { width: 720, margin: 3, errorCorrectionLevel: "M" }) });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return (
    <div>
      <button type="button" onClick={make}>產生 QR 碼</button>
      {failed ? <p className="jadmin-problem" role="alert">產生失敗，請再試一次。</p> : null}
      {made?.value === value ? (
        <p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made on this page */}
          <img src={made.image} alt="這個連結的 QR 碼" width={180} height={180} />
          <br />
          <a href={made.image} download="haofada-qr.png">下載圖片，印在交車單上</a>
        </p>
      ) : null}
    </div>
  );
}

function GoogleStatus({ config, google }: Pick<Data, "config" | "google">) {
  const row = (name: string, ok: boolean, missing: string) => (
    <li>
      <span className={ok ? "mk-on" : "mk-off"}>{ok ? "已設定" : missing}</span>
      <code>{name}</code>
    </li>
  );
  const ready = config.placeId && config.apiKey;
  return (
    <section className="panel" aria-labelledby="mk-google">
      <h2 id="mk-google">Google 地圖評價串接狀態</h2>
      <ul className="mk-config">
        {row("GOOGLE_PLACES_ID", config.placeId, "未設定")}
        {row("GOOGLE_PLACES_API_KEY", config.apiKey, "未設定")}
        {row("GOOGLE_REVIEW_URL", config.reviewUrl, "選填")}
      </ul>
      {google.mode === "google" ? (
        <>
          <p className="notice">
            已連線：★ {google.rating.toFixed(1)} · {google.userRatingCount.toLocaleString("en-US")} 則（<span translate="no">Google Maps</span>）
          </p>
          <ul className="mk-preview">
            {google.reviews.map((r, i) => (
              <li key={r.url ?? i}>
                <strong>{r.author}</strong> {"★".repeat(Math.round(r.rating))} <small>{r.relativeTime}</small>
                <br />
                {r.text}
              </li>
            ))}
          </ul>
        </>
      ) : ready ? (
        <p className="jadmin-problem">設定已填，但目前讀不到 Google 評分。請確認 Place ID、已啟用 Places API (New) 與金鑰限制，一分鐘後重新整理。</p>
      ) : (
        <p>尚未連線，官網只顯示前往 Google 地圖的按鈕，不列任何評分數字。填好 Place ID 與 API 金鑰並重新部署後就會即時顯示，步驟見 docs/line-journal-setup.md 第 6 節。</p>
      )}
      <div className="pills">
        <a href={google.mapsUrl} target="_blank" rel="noopener noreferrer">
          測試地圖連結 ↗
        </a>
        <a href={google.writeReviewUrl} target="_blank" rel="noopener noreferrer">
          測試評論連結 ↗
        </a>
      </div>
    </section>
  );
}

function ReplyHelper({ onExpired }: { onExpired: () => void }) {
  const [rating, setRating] = useState(5);
  const [result, setResult] = useState<ReviewReply | null>(null);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setProblem("");
    try {
      const res = await post("/api/admin/review-reply", {
        rating,
        reviewerName: form.get("reviewerName"),
        reviewText: form.get("reviewText"),
        serviceContext: form.get("serviceContext"),
      });
      const data = await res.json();
      if (res.status === 401) onExpired();
      else if (!res.ok) setProblem(data.error);
      else {
        setResult(data);
        setDraft(data.reply);
      }
    } catch {
      setProblem("連線失敗，請再試一次。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="mk-reply">
      <h2 id="mk-reply">AI Google 評論回覆助理</h2>
      <p>貼上客人的評論，產生回覆草稿。請核對後再自行貼到 Google 商家，系統不會自動送出，也不會保存評論。</p>
      <div className="mk-reply">
        <form onSubmit={submit}>
          <label>
            評論者名稱（選填）
            <input name="reviewerName" maxLength={40} autoComplete="off" />
          </label>
          <fieldset>
            <legend>星數</legend>
            <div className="mk-stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={rating === n} aria-label={`${n} 星`} onClick={() => setRating(n)}>
                  {n} ★
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            評論內容
            <textarea name="reviewText" rows={5} maxLength={4096} autoComplete="off" placeholder="只有星數、沒有文字的評論可以留空" />
          </label>
          <label>
            這次的車款或服務（選填）
            <input name="serviceContext" maxLength={200} autoComplete="off" placeholder="例如 六代勁戰 換機油" />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "產生中…" : "產生回覆"}
          </button>
          {problem ? (
            <p className="jadmin-problem" role="alert">
              {problem}
            </p>
          ) : null}
        </form>
        <div className="mk-result">
          <label>
            回覆草稿（可修改）
            <textarea rows={11} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="產生後會顯示在這裡" />
          </label>
          {result ? (
            <small>
              {result.tone === "positive" ? "正面評論" : "中性／負面評論"}・{result.engine === "gemini" ? "Gemini 潤飾" : "內建規則"}
              {result.redacted ? "・已遮蔽車牌或聯絡資料" : ""}
            </small>
          ) : null}
          <div className="pills">
            <CopyButton value={draft} label="複製回覆" />
          </div>
        </div>
      </div>
    </section>
  );
}

function Discovery({ baseUrl, configured }: { baseUrl: string; configured: boolean }) {
  const maps = buildUtmUrl(baseUrl, "/en", "google_maps");
  const markup = legacyBlock(baseUrl);
  return (
    <section className="panel mk-discovery" aria-labelledby="discovery-title">
      <h2 id="discovery-title">讓外籍車主找到門市</h2>
      <p>以下內容只供預覽和複製。請先確認官網網址再到各平台修改。</p>
      <details>
        <summary>舊官網的英文入口</summary>
        <p>在 WordPress 首頁導覽下方加入「自訂 HTML」區塊，貼上後先預覽英文連結。</p>
        <textarea readOnly aria-label="舊站英文入口 HTML" value={markup} rows={5} />
        <CopyButton value={markup} label="複製英文入口 HTML" />
      </details>
      <details>
        <summary>Google 地圖與英文店家介紹</summary>
        <p>英文貼文或推廣連結可使用下方網址。保留商家原名，發布前請核對營業時間與地址。</p>
        <input readOnly aria-label="地圖英文網址" value={maps} />
        <CopyButton value={maps} label="複製地圖英文網址" />
        <p lang="en">{profileDescription}</p>
        <CopyButton value={profileDescription} label="複製英文簡介" />
      </details>
      <details>
        <summary>Google 搜尋收錄與網站地圖</summary>
        <p>{configured ? "首頁已設定驗證標記，實際驗證結果請到 Google 查詢。" : "尚未設定 HTML 驗證標記。如果已用其他方式驗證，可直接查看收錄狀態。"}</p>
        <p>網址前置字元請使用 <bdi>{baseUrl}/</bdi>。驗證成功後，在「網站地圖」提交下方網址，再檢查英文首頁。</p>
        <input readOnly aria-label="網站地圖網址" value={baseUrl + "/sitemap.xml"} />
        <div className="pills">
          <CopyButton value={baseUrl + "/sitemap.xml"} label="複製網站地圖" />
          <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">開啟 Search Console ↗</a>
        </div>
      </details>
    </section>
  );
}

function Channels({ baseUrl, events }: { baseUrl: string; events: MarketingSummary | null }) {
  const [page, setPage] = useState<string>(PAGES[0][0]);
  const [channel, setChannel] = useState<Channel>("google_maps");
  const url = buildUtmUrl(baseUrl, page, channel);
  return (
    <section className="panel" aria-labelledby="mk-utm">
      <h2 id="mk-utm">免費管道連結與匿名成效</h2>
      <p>為英文或中文頁面產生連結與 QR 碼。下表合併兩種語言的操作次數，無法判斷訪客身分、實際到店或 AI 推薦次數。</p>
      <div className="mk-builder">
        <label>
          目標頁面
          <select value={page} onChange={(e) => setPage(e.target.value)}>
            {PAGES.map(([path, name]) => (
              <option key={path} value={path}>
                {name}（{path}）
              </option>
            ))}
          </select>
        </label>
        <label>
          放在哪個管道
          <select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
            {LINK_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="mk-url">
          專屬連結
          <input readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
        <CopyButton value={url} label="複製連結" />
        <QrButton value={url} />
      </div>
      {events ? (
        <>
          <h3>近 {events.days} 天點擊次數</h3>
          <table className="mk-table">
            <thead>
              <tr>
                <th scope="col">管道</th>
                {EVENTS.map((e) => (
                  <th scope="col" key={e}>
                    {EVENT_LABELS[e]}
                  </th>
                ))}
                <th scope="col">合計</th>
              </tr>
            </thead>
            <tbody>
              {events.channels.map((c) => (
                <tr key={c.channel}>
                  <th scope="row">{CHANNEL_LABELS[c.channel]}</th>
                  {EVENTS.map((e) => (
                    <td key={e} data-label={EVENT_LABELS[e]}>
                      {c.counts[e]}
                    </td>
                  ))}
                  <td data-label="合計">
                    <strong>{c.total}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>
            這是點擊次數，不是人數，也不代表預約成立。只存日期、管道與事件的加總，不含個資、網址或 cookie。儲存：
            {events.storage === "supabase" ? "Supabase" : "伺服器記憶體（重啟會清空）"}
          </small>
        </>
      ) : (
        <p className="jadmin-problem">讀不到統計。請確認 Supabase 已執行 003_marketing_events.sql。</p>
      )}
    </section>
  );
}

export function MarketingAdmin({ baseUrl, verificationConfigured }: { baseUrl: string; verificationConfigured: boolean }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [problem, setProblem] = useState("");

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/marketing", { cache: "no-store" });
      if (res.status === 503 || res.status === 401) return setLoad({ state: "login" });
      const data = await res.json();
      setLoad(res.ok ? { state: "ready", data } : { state: "error" });
    } catch {
      setLoad({ state: "error" });
    }
  }, []);

  useEffect(() => {
    // Initial load from the owner API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  async function logout() {
    setProblem((await signOut()) ? "" : "登出失敗，請再試一次。");
    await refresh();
  }

  if (load.state === "ready") {
    const { data } = load;
    return (
      <div className="hub container mk">
        <div className="stamp">MARKETING DESK　/　{data.mode === "demo" ? "示範模式" : "店主"}</div>
        <div className="hubbar">
          <h1>評論與免費流量</h1>
          <div className="pills">
            <Link className="action" href="/admin">
              ← 店主工作台
            </Link>
            <button type="button" onClick={() => refresh()}>
              重新整理
            </button>
            <button type="button" onClick={logout}>
              登出
            </button>
          </div>
        </div>
        {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
        <Discovery baseUrl={baseUrl} configured={verificationConfigured} />
        <GoogleStatus config={data.config} google={data.google} />
        <ReplyHelper onExpired={refresh} />
        <Channels baseUrl={baseUrl} events={data.events} />
      </div>
    );
  }

  return (
    <div className="hub container jadmin-login">
      <div className="stamp">MARKETING DESK　/　店主登入</div>
      <h1>評論與免費流量</h1>
      {load.state === "loading" ? <p role="status">載入中…</p> : null}
      {load.state === "error" ? (
        <>
          <p className="jadmin-problem" role="alert">暫時讀不到資料。</p>
          <button type="button" onClick={() => refresh()}>再試一次</button>
        </>
      ) : null}
      {load.state === "login" ? <SignIn onSignedIn={refresh} /> : null}
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
    </div>
  );
}
