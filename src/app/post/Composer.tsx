"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PostItem, PostType } from "@/lib/post/service";
import { api, ApiError } from "./PostApp";
import { forgetBatch, Uploader, type Batch, type LocalPhoto } from "./upload";

const MAX_PHOTOS = 20;
const WORDS: Record<PostType, { label: string; example: string }> = {
  journal: { label: "做了什麼", example: "例如：迪爵 換機油、清傳動" },
  used: { label: "車名、年份、里程、價格", example: "例如：勁戰 125 2019 23000公里 45000元" },
  new: { label: "車名、顏色、價格", example: "例如：JET SL 158 黑 98000元" },
};

export function Composer({ start, preview, discard, signedOut }: { start: Batch; preview: (item: PostItem, batch: Batch) => void; discard: () => void; signedOut: () => void }) {
  const [batch, setBatch] = useState(start);
  const [text, setText] = useState(start.text);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const uploader = useRef<Uploader | null>(null);
  const out = useRef(signedOut);
  const hint = useId();
  const words = WORDS[start.type];

  useEffect(() => {
    out.current = signedOut;
  });
  useEffect(() => {
    const u = new Uploader(structuredClone(start), setBatch, () => out.current());
    uploader.current = u;
    void u.run();
    return () => u.stop();
  }, [start]);

  const photos = batch.photos;
  const done = photos.filter((p) => p.state === "done").length;
  const failed = photos.filter((p) => p.state === "failed").length;
  const moving = photos.length - done - failed;
  const ready = done > 0 && moving === 0;

  const remove = async (p: LocalPhoto) => {
    uploader.current!.remove(p.id);
    if (p.photoId && batch.draftId)
      await api("", "POST", { action: "remove_photo", type: batch.type, id: batch.draftId, photoId: p.photoId }).catch((e: Error) => setError(e.message));
  };

  return (
    <form
      className="post-compose"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const { item } = await api<{ item: PostItem }>("", "POST", { action: "write", type: batch.type, id: batch.draftId, batch: batch.id, day: batch.day, form: { text } });
          preview(item, uploader.current!.batch);
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) signedOut();
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <label className="post-pick button">
        {photos.length ? "再選照片" : "從相簿選照片"}
        <input
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          className="vh"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // so the same photo can be chosen again after removing it
            const room = MAX_PHOTOS - photos.length;
            setError(files.length > room ? `一篇最多 ${MAX_PHOTOS} 張，只收前 ${Math.max(0, room)} 張。` : "");
            void uploader.current!.add(files.slice(0, Math.max(0, room)));
          }}
        />
      </label>
      {photos.length === 0 && <p className="post-hint">可以一次選很多張。第一張會當封面。</p>}

      {photos.length > 0 && (
        <>
          <p className="post-progress" role="status">
            {moving > 0 ? `上傳中 ${done} / ${photos.length}。訊號不好會自動再試，可以先寫下面那句話。` : failed ? `${done} 張已上傳，${failed} 張沒有成功。` : `${done} 張都上傳好了。`}
          </p>
          <ul className="post-photos">
            {photos.map((p, i) => <Tile key={p.id} photo={p} n={i + 1} remove={() => void remove(p)} retry={() => uploader.current!.retry(p.id)} />)}
          </ul>
        </>
      )}

      <label className="field">
        {words.label}
        <textarea
          value={text}
          rows={3}
          maxLength={2000}
          placeholder={words.example}
          aria-describedby={hint}
          onChange={(e) => {
            setText(e.target.value);
            uploader.current!.note(e.target.value);
          }}
        />
      </label>
      <p id={hint} className="post-hint">
        按鍵盤上的麥克風可以用說的。{batch.type === "journal" ? "" : "沒寫的項目，網站會顯示「請洽門市」。"}
      </p>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="post-actions post-dock">
        <button className="button" disabled={!ready || busy || !text.trim()}>
          {busy ? "整理中" : moving > 0 ? `照片上傳中 ${done} / ${photos.length}` : "看預覽"}
        </button>
      </div>
      {(photos.length > 0 || text) && (
        <button type="button" className="post-discard" onClick={async () => {
          uploader.current!.stop();
          if (batch.draftId) await api("", "POST", { action: "cancel", type: batch.type, id: batch.draftId }).catch(() => null);
          await forgetBatch(batch.id);
          discard();
        }}>不要這篇了</button>
      )}
    </form>
  );
}

function Tile({ photo, n, remove, retry }: { photo: LocalPhoto; n: number; remove: () => void; retry: () => void }) {
  const src = useMemo(() => (photo.blob && photo.blob.type !== "image/heic" ? URL.createObjectURL(photo.blob) : null), [photo.blob]);
  useEffect(() => () => void (src && URL.revokeObjectURL(src)), [src]);
  return (
    <li data-state={photo.state}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={`第 ${n} 張`} /> : <span className="post-blank">{photo.blob ? "iPhone 照片" : photo.state === "failed" ? "" : "處理中"}</span>}
      {photo.state === "sending" && <i className="post-moving" />}
      {photo.state === "failed" && (
        <div className="post-failed">
          <span>{photo.message}</span>
          {photo.blob && <button type="button" onClick={retry}>重試</button>}
        </div>
      )}
      <button type="button" className="post-remove" onClick={remove} aria-label={`移除第 ${n} 張`}>×</button>
    </li>
  );
}
