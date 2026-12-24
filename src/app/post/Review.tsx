"use client";

import { useRef, useState } from "react";
import type { PostForm, PostItem } from "@/lib/post/service";
import { api } from "./PostApp";

type Facts = Record<"name" | "priceTwd" | "year" | "mileageKm" | "displacementCc" | "color" | "note", string>;
const said = (n: number | null) => (n === null ? "" : String(n));
const factsOf = (b: NonNullable<PostItem["bike"]>): Facts => ({
  name: b.name, priceTwd: said(b.priceTwd), year: said(b.year), mileageKm: said(b.mileageKm), displacementCc: said(b.displacementCc), color: b.color, note: b.note,
});
const partLines = (p: NonNullable<PostItem["journal"]>) => p.parts.map((x) => [x.name, x.partNo].filter(Boolean).join(" ")).join("\n");
/** 「機油濾芯 15410-ABC」: the last word is a part number when it holds a digit and no Chinese. */
const readParts = (text: string) =>
  text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = /^(.+?)\s+([A-Za-z0-9-]*\d[A-Za-z0-9-]*)$/.exec(l);
    return m ? { name: m[1], partNo: m[2] } : { name: l };
  });

export function Review({ start, instagram, edit, published, cancelled }: {
  start: PostItem; instagram: boolean; edit?: () => void; published: (item: PostItem, instagram: boolean) => void; cancelled: () => void;
}) {
  const [item, setItem] = useState(start);
  const [facts, setFacts] = useState<Facts | null>(start.bike ? factsOf(start.bike) : null);
  const [note, setNote] = useState(start.journal?.note ?? "");
  const [more, setMore] = useState({ bikeModel: start.journal?.bikeModel ?? "", parts: start.journal ? partLines(start.journal) : "", manual: start.journal?.manual?.title ?? "", manualUrl: start.journal?.manual?.url ?? "" });
  const [changed, setChanged] = useState(false);
  const [checked, setChecked] = useState(false);
  const [also, setAlso] = useState(instagram);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  const viewer = useRef<HTMLDialogElement>(null);

  const attempt = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
      // Someone added a photo elsewhere: show it before anything goes out.
      const fresh = await api<{ item: PostItem }>(`?type=${item.type}&id=${encodeURIComponent(item.id)}`).catch(() => null);
      if (fresh && fresh.item.seen !== item.seen) {
        setItem(fresh.item);
        setChecked(false);
      }
    }
    setBusy("");
  };
  const save = async (): Promise<PostItem> => {
    if (!changed) return item;
    const form: PostForm = facts
      ? { facts }
      : { text: note, bikeModel: more.bikeModel, parts: readParts(more.parts), manual: more.manual ? { title: more.manual, url: more.manualUrl } : null };
    const { item: next } = await api<{ item: PostItem }>("", "POST", { action: "write", type: item.type, id: item.id, form });
    setItem(next);
    if (next.bike) setFacts(factsOf(next.bike));
    if (next.journal) setMore({ bikeModel: next.journal.bikeModel, parts: partLines(next.journal), manual: next.journal.manual?.title ?? "", manualUrl: next.journal.manual?.url ?? "" });
    setChanged(false);
    return next;
  };
  const photo = (action: string) =>
    attempt(action, async () => {
      const { item: next } = await api<{ item: PostItem }>("", "POST", { action, type: item.type, id: item.id, photoId: zoom });
      setItem(next);
      viewer.current?.close();
    });
  const fact = (key: keyof Facts, label: string, empty: string, numeric = false) => (
    <label className="field" key={key}>
      {label}
      <input
        value={facts![key]}
        inputMode={numeric ? "numeric" : undefined}
        placeholder={empty}
        onChange={(e) => {
          setFacts({ ...facts!, [key]: numeric ? e.target.value.replace(/\D/g, "") : e.target.value });
          setChanged(true);
        }}
      />
    </label>
  );

  return (
    <div className="post-review">
      <section aria-label="照片">
        <p className="post-hint">每張都點開看一下，確認沒有車牌和人臉。第一張是封面。</p>
        <ul className="post-photos post-big">
          {item.photos.map((p, i) => (
            <li key={p.id}>
              <button type="button" onClick={() => { setZoom(p.id); viewer.current?.showModal(); }} aria-label={`放大第 ${i + 1} 張`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt="" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {facts && (
        <section className="post-facts" aria-label="車子資料">
          {item.bike!.unresolved.length > 0 && <p className="error" role="alert">看不懂這些數字：{item.bike!.unresolved.join("、")}。請填在正確的格子裡。</p>}
          {fact("name", "車名", "必填，例如 勁戰 125")}
          {fact("priceTwd", "價格（元）", "空白會顯示「請洽門市」", true)}
          {fact("year", "年份（西元）", "空白會顯示「請洽門市」", true)}
          {item.type === "used" && fact("mileageKm", "里程（公里）", "空白會顯示「請洽門市」", true)}
          {fact("displacementCc", "排氣量（cc）", "空白就不顯示", true)}
          {fact("color", "車色", "空白就不顯示")}
          <label className="field">備註<textarea rows={2} value={facts.note} placeholder="例如：剛換電瓶，可現場試車" onChange={(e) => { setFacts({ ...facts, note: e.target.value }); setChanged(true); }} /></label>
        </section>
      )}

      {item.journal && (
        <section className="post-article" aria-label="文章">
          <h2>{item.title || "還沒有標題"}</h2>
          <p>{item.journal.summary}</p>
          <label className="field">說明<textarea rows={3} value={note} placeholder="例如：迪爵 換機油、清傳動" onChange={(e) => { setNote(e.target.value); setChanged(true); }} /></label>
          <details>
            <summary>原廠零件、手冊（可不填）</summary>
            <label className="field">車款<input value={more.bikeModel} onChange={(e) => { setMore({ ...more, bikeModel: e.target.value }); setChanged(true); }} /></label>
            <label className="field">用了哪些原廠零件，一行一個<textarea rows={2} value={more.parts} placeholder="機油濾芯 15410-XXX-000" onChange={(e) => { setMore({ ...more, parts: e.target.value }); setChanged(true); }} /></label>
            <label className="field">依哪本手冊施工<input value={more.manual} onChange={(e) => { setMore({ ...more, manual: e.target.value }); setChanged(true); }} /></label>
          </details>
          {changed && <button type="button" className="button button-plain" disabled={busy !== ""} onClick={() => attempt("save", async () => void (await save()))}>{busy === "save" ? "更新中" : "更新文章"}</button>}
        </section>
      )}

      <section className="post-publish enamel">
        <label className="post-check"><input type="checkbox" className="tick" checked={checked} onChange={(e) => setChecked(e.target.checked)} />照片我都看過，沒有車牌和人臉</label>
        {instagram && <label className="post-check"><input type="checkbox" className="tick" checked={also} onChange={(e) => setAlso(e.target.checked)} />也發到 Instagram</label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="button button-call" disabled={!checked || busy !== "" || (facts !== null && !facts.name.trim())} onClick={() => attempt("publish", async () => {
          const latest = await save();
          const { item: live } = await api<{ item: PostItem }>("", "POST", { action: "publish", type: item.type, id: item.id, seen: latest.seen, checked, instagram: instagram && also });
          published(live, instagram && also);
        })}>{busy === "publish" ? "發布中" : "發布到官網"}</button>
        <div className="post-links">
          {edit && <button type="button" className="post-discard" onClick={edit}>回去改照片</button>}
          <button type="button" className="post-discard" disabled={busy !== ""} onClick={() => attempt("cancel", async () => {
            await api("", "POST", { action: "cancel", type: item.type, id: item.id });
            cancelled();
          })}>不要這篇了</button>
        </div>
      </section>

      <dialog ref={viewer} className="post-viewer" aria-label="照片" onClose={() => setZoom(null)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {zoom && <img src={item.photos.find((p) => p.id === zoom)?.src} alt="" />}
        <div>
          {item.photos[0]?.id !== zoom && <button type="button" disabled={busy !== ""} onClick={() => photo("cover")}>當封面</button>}
          <button type="button" disabled={busy !== ""} onClick={() => photo("remove_photo")}>刪掉這張</button>
          <button type="button" autoFocus onClick={() => viewer.current?.close()}>關閉</button>
        </div>
      </dialog>
    </div>
  );
}
