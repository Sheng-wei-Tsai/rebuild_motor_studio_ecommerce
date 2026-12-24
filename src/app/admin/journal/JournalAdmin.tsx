"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { buildGbpPost, buildThreadsPost } from "@/lib/journal/copywriter";
import type { JournalDraft } from "@/lib/journal/types";
import "./journal-admin.css";

type Mode = "token" | "demo" | "unavailable";
type Load =
  | { state: "loading" }
  | { state: "login"; mode: Mode }
  | { state: "unavailable" }
  | { state: "ready"; mode: Mode; storage: string; drafts: JournalDraft[] };

const statusName: Record<JournalDraft["status"], string> = {
  collecting: "收集中",
  preview_ready: "待發布",
  published: "已發布",
  cancelled: "已取消",
};
const sourceName: Record<JournalDraft["source"], string> = {
  line: "LINE 傳圖",
  shortcut: "iPhone 捷徑",
  admin: "後台上傳",
  phone: "手機發文頁",
  album: "共用資料夾",
};

async function api(method: string, body?: unknown) {
  const res = await fetch("/api/admin/journal", {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function JournalAdmin({ focus, bookingUrl }: { focus?: string; bookingUrl: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [selected, setSelected] = useState<string | undefined>(focus);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");

  const refresh = useCallback(async () => {
    const { res, data } = await api("GET");
    if (res.status === 503) return setLoad({ state: "unavailable" });
    if (res.status === 401) return setLoad({ state: "login", mode: data.mode });
    setLoad({ state: "ready", mode: data.mode, storage: data.storage, drafts: data.drafts });
  }, []);

  useEffect(() => {
    // Initial load from the owner API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const drafts = load.state === "ready" ? load.drafts : [];
  const current = drafts.find((d) => d.id === selected) ?? drafts[0];

  async function act(body: Record<string, unknown>, done: string, method = "POST") {
    setProblem("");
    setNotice("");
    const { res, data } = await api(method, body);
    if (!res.ok) {
      setProblem(data.error ?? "操作失敗");
      return null;
    }
    setNotice(done);
    await refresh();
    if (data.draft?.id) setSelected(data.draft.id);
    return data;
  }

  async function login(e: FormEvent<HTMLFormElement>, demo: boolean) {
    e.preventDefault();
    const token = new FormData(e.currentTarget).get("token");
    const { res } = await api("POST", demo ? { action: "login", demo: true } : { action: "login", token });
    if (!res.ok) return setProblem("登入失敗，請確認權杖。");
    setProblem("");
    await refresh();
  }

  if (load.state === "loading")
    return (
      <div className="hub container">
        <p role="status">載入中…</p>
      </div>
    );

  if (load.state === "unavailable")
    return (
      <div className="hub container">
        <div className="stamp">JOURNAL DESK</div>
        <h1>維修日誌後台</h1>
        <p className="notice">正式環境尚未設定 JOURNAL_ADMIN_TOKEN，後台已停用。設定方式見 docs/line-journal-setup.md。</p>
      </div>
    );

  if (load.state === "login")
    return (
      <div className="hub container jadmin-login">
        <div className="stamp">JOURNAL DESK　/　店主登入</div>
        <h1>維修日誌後台</h1>
        {load.mode === "token" ? (
          <form onSubmit={(e) => login(e, false)}>
            <label>
              管理權杖（JOURNAL_ADMIN_TOKEN）
              <input name="token" type="password" autoComplete="current-password" required />
            </label>
            <button className="primary" type="submit">
              登入
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => login(e, true)}>
            <p>本機／示範環境未設定 JOURNAL_ADMIN_TOKEN。示範登入只在非正式環境有效，資料存在伺服器記憶體。</p>
            <button className="primary" type="submit">
              示範登入
            </button>
          </form>
        )}
        {problem && <p className="jadmin-problem" role="alert">{problem}</p>}
      </div>
    );

  return (
    <div className="hub container jadmin">
      <div className="stamp">JOURNAL DESK　/　{load.mode === "demo" ? "示範模式" : "店主"}</div>
      <div className="hubbar">
        <h1>維修日誌後台</h1>
        <div className="pills">
          <Link className="action" href="/journal">
            看官網日誌 →
          </Link>
          <button type="button" onClick={() => act({ action: "logout" }, "已登出")}>
            登出
          </button>
        </div>
      </div>
      <p>
        LINE 傳圖與 iPhone 捷徑上傳的草稿都在這裡。照片已自動移除 GPS／EXIF；發布前請逐張確認沒有客人車牌與人臉。
        儲存：{load.storage === "supabase" ? "Supabase" : "伺服器記憶體（重啟會清空）"}
      </p>
      {notice && <p role="status">{notice}</p>}
      {problem && <p className="jadmin-problem" role="alert">{problem}</p>}

      <div className="jadmin-layout">
        <aside aria-label="草稿列表">
          <ul className="jadmin-list">
            {drafts.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  aria-pressed={current?.id === d.id}
                  onClick={() => {
                    setSelected(d.id);
                    setNotice("");
                    setProblem("");
                  }}
                >
                  <span className={`jadmin-status s-${d.status}`}>{statusName[d.status]}</span>
                  <strong>{d.title || "（尚未產生標題）"}</strong>
                  <small>
                    {d.batchDate}・{sourceName[d.source]}・{d.photos.length} 張
                  </small>
                </button>
              </li>
            ))}
          </ul>
          <UploadForm
            onUpload={(body) => act({ action: "upload", ...body }, "已建立草稿並產生文案。")}
          />
        </aside>
        {current ? <DraftEditor key={current.id + current.updatedAt} draft={current} act={act} bookingUrl={bookingUrl} /> : <p>沒有草稿。</p>}
      </div>
    </div>
  );
}

function DraftEditor({
  draft,
  act,
  bookingUrl,
}: {
  draft: JournalDraft;
  act: (body: Record<string, unknown>, done: string, method?: string) => Promise<unknown>;
  bookingUrl: string;
}) {
  const [title, setTitle] = useState(draft.title);
  const [summary, setSummary] = useState(draft.summary);
  const [body, setBody] = useState(draft.bodyMarkdown);
  const [caption, setCaption] = useState(draft.igCaption);
  const [hashtags, setHashtags] = useState(draft.igHashtags.join(" "));
  const [gbp, setGbp] = useState(() => buildGbpPost(draft, { bookingUrl }));
  const [threads, setThreads] = useState(() => buildThreadsPost(draft));
  const [copied, setCopied] = useState("");
  const [checked, setChecked] = useState(draft.plateChecked);
  const editable = draft.status !== "cancelled";
  const published = draft.status === "published";

  const fields = () => ({
    id: draft.id,
    title,
    summary,
    bodyMarkdown: body,
    igCaption: caption,
    igHashtags: hashtags.split(/\s+/).filter(Boolean),
  });
  const save = () => act(fields(), "已儲存修改。", "PATCH");

  async function copy(channel: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(channel);
    setTimeout(() => setCopied(""), 2000);
  }

  return (
    <section className="jadmin-editor" aria-label="草稿內容">
      <div className="jadmin-head">
        <span className={`jadmin-status s-${draft.status}`}>{statusName[draft.status]}</span>
        <small>
          {draft.batchDate}・{sourceName[draft.source]}・IG：{draft.igStatus}
        </small>
        {published && draft.slug && (
          <Link href={`/journal/${draft.slug}`} target="_blank">
            /journal/{draft.slug} ↗
          </Link>
        )}
      </div>

      <div className="jadmin-photos">
        {draft.photos.map((p, i) => (
          <figure key={p.id}>
            {/* Owner-only preview of stripped photos (may be private URLs). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.publicUrl} alt={`照片 ${i + 1}`} loading="lazy" />
            <figcaption>
              {p.exifStripped ? "EXIF/GPS 已移除" : "未處理"}
              {editable && !published && (
                <button type="button" onClick={() => act({ action: "remove_photo", id: draft.id, photoId: p.id }, "已移除照片。")}>
                  移除
                </button>
              )}
            </figcaption>
          </figure>
        ))}
        {draft.photos.length === 0 && <p>尚無照片。</p>}
      </div>

      <label className="jadmin-check">
        <input
          type="checkbox"
          checked={checked}
          disabled={!editable || published}
          onChange={(e) => {
            setChecked(e.target.checked);
            void act({ ...fields(), plateChecked: e.target.checked }, "已更新隱私確認。", "PATCH");
          }}
        />
        已確認無車牌與人臉
      </label>

      <label>
        標題
        <input value={title} onChange={(e) => setTitle(e.target.value)} disabled={!editable} />
      </label>
      <label>
        摘要
        <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} disabled={!editable} />
      </label>
      <label>
        內文（Markdown）
        <textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} disabled={!editable} />
      </label>
      <label>
        IG 文案
        <textarea rows={5} value={caption} onChange={(e) => setCaption(e.target.value)} disabled={!editable} />
      </label>
      <label>
        IG Hashtags
        <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} disabled={!editable} />
      </label>
      <label>
        Google 商家動態
        <textarea rows={5} value={gbp} onChange={(e) => setGbp(e.target.value)} disabled={!editable} />
      </label>
      <label>
        Threads 師傅筆記
        <textarea rows={7} value={threads} onChange={(e) => setThreads(e.target.value)} disabled={!editable} />
      </label>
      <small>這兩則依師傅筆記自動產生，可先修改再複製，修改不會儲存。含金額的句子會自動略過。</small>
      <details>
        <summary>師傅原始筆記</summary>
        <pre className="jadmin-notes">{draft.rawNotes || "（無）"}</pre>
      </details>

      <div className="pills">
        {(
          [
            ["複製 IG 文案＋Hashtags", `${caption}\n\n${hashtags}`],
            ["複製 Google 商家動態", gbp],
            ["複製 Threads 師傅筆記", threads],
          ] as const
        ).map(([label, text]) => (
          <button key={label} type="button" onClick={() => copy(label, text)}>
            {copied === label ? "已複製 ✓" : label}
          </button>
        ))}
        {editable && (
          <button type="button" onClick={save}>
            儲存修改
          </button>
        )}
        {!published && editable && (
          <>
            <button type="button" onClick={() => act({ action: "regenerate", id: draft.id }, "已重新整理文案。")}>
              重新整理文案
            </button>
            <button
              type="button"
              className="primary"
              disabled={!checked || !draft.plateChecked || draft.photos.length === 0}
              onClick={() => save().then(() => act({ action: "publish", id: draft.id }, "已發布到官網。"))}
            >
              發布到官網
            </button>
            <button type="button" onClick={() => act({ action: "cancel", id: draft.id }, "已取消草稿。")}>
              取消草稿
            </button>
          </>
        )}
      </div>
      {!checked && !published && <small>勾選「已確認無車牌與人臉」後才能發布。</small>}
    </section>
  );
}

function UploadForm({ onUpload }: { onUpload: (body: Record<string, unknown>) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const files = data.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return;
    setBusy(true);
    try {
      const photos = await Promise.all(
        files.slice(0, 20).map(async (f) => ({ filename: f.name, mimeType: f.type, dataBase64: await readAsBase64(f) })),
      );
      await onUpload({ photos, note: String(data.get("note") ?? "") });
      form.reset();
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="jadmin-upload" onSubmit={submit}>
      <h2>快速測試上傳（本機／示範）</h2>
      <label>
        照片（JPEG／PNG／WebP，每張 10 MB 內）
        <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required />
      </label>
      <label>
        施工說明
        <textarea name="note" rows={3} placeholder="例：JET SL 換機油、傳動清潔，皮帶還很新" />
      </label>
      <button className="primary" type="submit" disabled={busy}>
        {busy ? "上傳中…" : "上傳並產生草稿"}
      </button>
      <small>
        iPhone 捷徑設定步驟見 <code>docs/line-journal-setup.md</code>（POST /api/journal/shortcut-upload）。
      </small>
    </form>
  );
}
