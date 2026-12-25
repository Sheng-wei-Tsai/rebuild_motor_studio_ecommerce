"use client";

import { useState, type FormEvent } from "react";
import type { ManualsData } from "@/app/api/admin/manuals/route";
import { adminFetch } from "@/components/admin/api";
import { manualRef, manualRefLine, pageUrl, shopManualRef, type ManualRef } from "@/lib/manuals/ref";
import { findFaults, squash } from "@/lib/manuals/search";
import type { Model, ShopManual } from "@/lib/manuals/types";

export type DeskSource = ManualsData["sources"][number];
export type DeskState = ManualsData["states"][number];
export type Tools = { data: ManualsData; sources: Map<string, DeskSource>; states: Map<string, DeskState>; refresh: () => Promise<void> };

export const post = (url: string, body: unknown) =>
  adminFetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const day = (iso: string) => new Date(iso).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" });

/** A technician said the numbers are out of date: hide them until the data files were read again after that. */
export const outdated = (state: DeskState | undefined, checkedOn: string) =>
  state?.outcome === "needs_update" && Boolean(state.confirmedAt) && checkedOn <= new Date(state.confirmedAt!).toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });

/** The technician's name stays on this phone, so it is typed once. */
const NAME_KEY = "hfd-manuals-by";
const savedName = () => {
  try { return localStorage.getItem(NAME_KEY) ?? ""; } catch { return ""; }
};
const saveName = (name: string) => {
  try { localStorage.setItem(NAME_KEY, name); } catch { /* private window */ }
};

export function CopyRef({ value, label = "複製到日誌" }: { value: ManualRef; label?: string }) {
  const [state, setState] = useState<"" | "done" | "manual">("");
  const line = manualRefLine(value);
  return (
    <>
      <button type="button" className="mx-copy" onClick={async () => {
        try {
          await navigator.clipboard.writeText(line);
          setState("done");
          setTimeout(() => setState(""), 2500);
        } catch {
          setState("manual");
        }
      }}>{state === "done" ? "已複製" : label}</button>
      {state === "manual" ? <input className="mx-line" readOnly value={line} aria-label="參考手冊，請長按複製" onFocus={(e) => e.target.select()} autoFocus /> : null}
      <span className="vh" role="status">{state === "done" ? "已複製參考手冊" : ""}</span>
    </>
  );
}

/** One citation: which document, which page, when it was last read. */
export function Cite({ source, page, checkedOn }: { source: DeskSource; page?: number; checkedOn?: string }) {
  return (
    <div className="mx-cite">
      <a href={pageUrl(source.url, page)} target="_blank" rel="noreferrer" aria-label={`打開原廠文件：${source.title}${page ? ` PDF 第 ${page} 頁` : ""}`}>
        {page ? <>原廠 PDF 第 <b>{page}</b> 頁</> : "打開原廠文件"}
      </a>
      <CopyRef value={manualRef(source, page)} />
      <small>{source.title}{source.edition ? `，${source.edition}` : ""}{checkedOn ? `。${checkedOn.replaceAll("-", "/")} 核對` : ""}</small>
    </div>
  );
}

export function SourceReview({ id, tools }: { id: string; tools: Tools }) {
  const state = tools.states.get(id)!;
  const source = tools.sources.get(id)!;
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const outcome = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const form = new FormData(e.currentTarget);
    const by = String(form.get("by")).trim();
    setBusy(true);
    const res = await post("/api/admin/manuals", { action: "confirm", source: id, changedAt: state.changedAt, by, note: String(form.get("note")).trim(), outcome }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      saveName(by);
      await tools.refresh();
    } else {
      setProblem(res?.status === 409 ? "原廠又更新了一次，請重新打開文件再核對。" : "沒有存成功，請再試一次。");
      if (res?.status === 409) await tools.refresh();
    }
  }
  return (
    <form className="mx-confirm" onSubmit={send} aria-label={`核對 ${source.title}`}>
      <strong>{source.title}</strong>
      <p>{state.result === "missing" ? "原廠連結打不開了" : "原廠換了內容"}，{day(state.changedAt!)} 發現。系統沒有改任何數值。</p>
      <a className="mx-open" href={source.url} target="_blank" rel="noreferrer">打開原廠文件</a>
      <div className="mx-fields">
        <label>核對的技師<input name="by" required maxLength={40} defaultValue={savedName()} autoComplete="name" /></label>
        <label>備註（可不填）<input name="note" maxLength={300} placeholder="哪一頁、改了什麼" /></label>
      </div>
      <div className="mx-two">
        <button type="submit" value="still_valid" disabled={busy}>數值仍正確</button>
        <button type="submit" value="needs_update" disabled={busy}>數值要更新</button>
      </div>
      {problem ? <p className="mx-problem" role="alert">{problem}</p> : null}
    </form>
  );
}

export function FaultList({ code, brand, model, tools, open }: { code: string; brand: string | null; model?: string; tools: Tools; open: (id: string) => void }) {
  const hits = brand && brand !== "yamaha" ? [] : findFaults(tools.data.faults, code, model);
  const models = new Map(tools.data.models.map((m) => [m.id, m]));
  return (
    <section className="mx-faults" aria-label={`故障碼 ${code}`}>
      <h2><b>{code}</b></h2>
      {hits.length === 0 ? (
        <div className="mx-none"><strong>原廠資料待補</strong><p>只有山葉公開了故障碼表，這個代碼不在裡面。其他品牌要用原廠診斷工具讀取並查維修手冊。</p></div>
      ) : (
        <>
          <p>依山葉公開的 OBD 故障碼表。同一個代碼在不同車型的意思可能不同，先選車型。</p>
          {hits.map((f) => (
            <div key={f.part + f.fault} className="mx-fault">
              <strong>{f.part}</strong><span>{f.fault}</span>
              <div>{Object.keys(f.at).map((id) => <button type="button" key={id} onClick={() => open(id)}>{models.get(id)!.name}</button>)}</div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

const matches = (s: ShopManual, m: Model) => s.brand === m.brand && (!s.model || squash(m.name).includes(squash(s.model)) || squash(s.model).includes(squash(m.name)) || m.codes.some((c) => squash(s.model).includes(squash(c))));

/** The shop's own licensed copies: where they are, never the files. */
export function ShopManuals({ tools, model }: { tools: Tools; model?: Model }) {
  const [problem, setProblem] = useState("");
  const [asking, setAsking] = useState("");
  const { data, refresh } = tools;
  const list = model ? data.shop.filter((s) => matches(s, model)) : data.shop;

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const res = await post("/api/admin/manuals", { action: "add", ...body }).catch(() => null);
    const error = res?.ok ? "" : ((await res?.json().catch(() => null))?.error ?? "");
    setProblem(res?.ok ? "" : error === "no_place" ? "請填放在哪裡，或貼上私人連結。" : error === "bad_link" ? "私人連結要以 https:// 開頭。" : "沒有存成功，請檢查欄位後再試一次。");
    if (res?.ok) {
      saveName(String(body.by).trim());
      form.reset();
      await refresh();
    }
  }
  async function remove(id: string) {
    const res = await post("/api/admin/manuals", { action: "remove", id }).catch(() => null);
    setProblem(res?.ok ? "" : "沒有刪除成功，請再試一次。");
    setAsking("");
    await refresh();
  }

  return (
    <section className="mx-shop" aria-label="本店手冊">
      <h2>本店手冊</h2>
      {list.length ? (
        <ul>
          {list.map((s) => (
            <li key={s.id}>
              <strong>{s.title}</strong>
              <span>{[data.brands.find((b) => b.id === s.brand)?.nameCn, s.model, s.edition].filter(Boolean).join("，")}</span>
              {s.location ? <span>放在：{s.location}</span> : null}
              <div className="mx-cite">
                {s.link ? <a href={s.link} target="_blank" rel="noreferrer">打開私人連結</a> : null}
                <CopyRef value={shopManualRef(s)} />
                {asking === s.id ? (
                  <><button type="button" className="danger" onClick={() => remove(s.id)}>確定刪除登記</button><button type="button" onClick={() => setAsking("")}>保留</button></>
                ) : <button type="button" onClick={() => setAsking(s.id)}>刪除登記</button>}
                <small>{s.addedBy}，{day(s.addedAt)} 登記</small>
              </div>
            </li>
          ))}
        </ul>
      ) : <p>{data.storage ? "還沒有登記。店裡有合法取得的維修手冊，登記書名和放的位置，技師就找得到。" : "暫時讀不到登記內容。"}</p>}
      <details>
        <summary>登記一本手冊</summary>
        <form onSubmit={add}>
          <label>品牌<select name="brand" defaultValue={model?.brand ?? data.brands[0].id}>{data.brands.map((b) => <option key={b.id} value={b.id}>{b.nameCn}</option>)}</select></label>
          <label>車型（整個品牌通用可不填）<input name="model" maxLength={80} defaultValue={model?.name} /></label>
          <label>書名<input name="title" required maxLength={120} placeholder="例：GP 125 維修手冊" /></label>
          <label>版次或日期<input name="edition" maxLength={60} /></label>
          <label>放在哪裡<input name="location" maxLength={120} placeholder="例：辦公室書櫃第二層" /></label>
          <label>私人連結（只有登入後看得到）<input name="link" type="url" maxLength={500} placeholder="https://" /></label>
          <label>登記的人<input name="by" required maxLength={40} defaultValue={savedName()} /></label>
          <p>不要上傳手冊檔案，也不要貼公開分享的連結。複製到日誌時只帶書名和版次。</p>
          <button type="submit" className="primary">登記</button>
        </form>
      </details>
      {problem ? <p className="mx-problem" role="alert">{problem}</p> : null}
    </section>
  );
}
