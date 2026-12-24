"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { shrink } from "@/app/post/upload";
import { KIND_NAME, STATUS_NAME, vehiclePath, type Vehicle, type VehicleKind } from "@/lib/vehicles/types";
import "../journal/journal-admin.css";
import { Phones } from "./Phones";

/** `seen`: fingerprint of the photos on screen. Publishing sends it back. */
type Listed = Vehicle & { seen: string };
type Data = { mode: string; storage: string; instagram: boolean; vehicles: Listed[]; igErrors: Record<string, string> };
type Load = { state: "loading" } | { state: "login"; mode: string } | { state: "unavailable" } | ({ state: "ready" } & Data);
type Act = (body: Record<string, unknown>, done: string, method?: string) => Promise<{ vehicle?: Vehicle; message?: string } | null>;

export async function call(path: string, method = "GET", body?: unknown) {
  const res = await fetch(`/api/admin/${path}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  return { res, data: await res.json().catch(() => ({})) };
}
const base64 = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });

export function VehicleAdmin({ focus }: { focus?: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [selected, setSelected] = useState(focus);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");

  const refresh = useCallback(async () => {
    const { res, data } = await call("vehicles");
    if (res.status === 401) setLoad({ state: "login", mode: data.mode });
    else if (res.status === 503 && data.mode) setLoad({ state: "unavailable" });
    else if (res.ok) setLoad({ state: "ready", ...data });
    else setProblem(data.error ?? "暫時讀不到資料，請重新整理。");
  }, []);
  useEffect(() => {
    // Initial load from the owner API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const act: Act = async (body, done, method = "POST") => {
    setProblem("");
    setNotice("");
    const { res, data } = await call("vehicles", method, body);
    if (!res.ok) {
      setProblem(data.error ?? "操作失敗");
      return null;
    }
    setNotice(data.message ?? done);
    if (data.vehicle) setSelected(data.vehicle.id);
    await refresh();
    return data;
  };

  if (load.state === "loading") return <div className="hub container"><p role="status">{problem || "載入中…"}</p></div>;
  if (load.state === "unavailable")
    return <div className="hub container"><h1>二手車、新車</h1><p className="notice">正式環境尚未設定 JOURNAL_ADMIN_TOKEN，後台已停用。設定方式見 docs/line-journal-setup.md。</p></div>;
  if (load.state === "login")
    return (
      <div className="hub container jadmin-login">
        <h1>二手車、新車</h1>
        <form onSubmit={async (e) => {
          e.preventDefault();
          const token = new FormData(e.currentTarget).get("token");
          const { res } = await call("journal", "POST", load.mode === "token" ? { action: "login", token } : { action: "login", demo: true });
          if (!res.ok) return setProblem("登入失敗，請確認權杖。");
          setProblem("");
          await refresh();
        }}>
          {load.mode === "token" ? <label>管理權杖（JOURNAL_ADMIN_TOKEN）<input name="token" type="password" autoComplete="current-password" required /></label> : <p>本機環境未設定權杖。示範登入只在非正式環境有效，資料存在伺服器記憶體。</p>}
          <button className="primary">{load.mode === "token" ? "登入" : "示範登入"}</button>
        </form>
        {problem && <p className="jadmin-problem" role="alert">{problem}</p>}
      </div>
    );

  const current = load.vehicles.find((v) => v.id === selected) ?? load.vehicles[0];
  return (
    <div className="hub container jadmin">
      <div className="hubbar">
        <h1>二手車、新車</h1>
        <div className="pills">
          <Link className="action" href="/used-bikes">看官網二手車 →</Link>
          <Link href="/admin/journal">維修日誌後台</Link>
        </div>
      </div>
      <p>LINE、手機發文頁和共用資料夾登記的車都在這裡。沒填的價格、里程和年份，官網會顯示「請洽門市」。{load.storage === "memory" && "目前資料存在伺服器記憶體，重啟會清空。"}</p>
      {notice && <p role="status" style={{ whiteSpace: "pre-line" }}>{notice}</p>}
      {problem && <p className="jadmin-problem" role="alert">{problem}</p>}
      <div className="jadmin-layout">
        <aside aria-label="車輛列表">
          <ul className="jadmin-list">
            {load.vehicles.map((v) => (
              <li key={v.id}>
                <button type="button" aria-pressed={current?.id === v.id} onClick={() => { setSelected(v.id); setNotice(""); setProblem(""); }}>
                  <span className={`jadmin-status s-${v.status === "draft" ? "preview_ready" : v.status}`}>{STATUS_NAME[v.status]}</span>
                  <strong>{v.name || "（還沒有車名）"}</strong>
                  <small>{KIND_NAME[v.kind]}・{v.photos.length} 張照片</small>
                </button>
              </li>
            ))}
          </ul>
          <NewVehicle act={act} />
        </aside>
        {current ? <Editor key={current.id + current.updatedAt + current.photos.length} v={current} act={act} instagram={load.instagram} igError={load.igErrors[current.id]} /> : <p>還沒有登記的車。</p>}
      </div>
      <Phones />
    </div>
  );
}

function NewVehicle({ act }: { act: Act }) {
  const [busy, setBusy] = useState(false);
  return (
    <form className="jadmin-upload" onSubmit={async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const data = new FormData(form);
      setBusy(true);
      if (await act({ action: "create", kind: data.get("kind") as VehicleKind, text: data.get("text") }, "已建立草稿，請加照片。")) form.reset();
      setBusy(false);
    }}>
      <h2>登記一台車</h2>
      <label>種類<select name="kind"><option value="used">二手車</option><option value="new">新車</option></select></label>
      <label>一句話<textarea name="text" rows={2} required placeholder="勁戰 125 2019 23000公里 45000元" /></label>
      <button className="primary" disabled={busy}>建立草稿</button>
    </form>
  );
}

const FIELDS = [["name", "車名"], ["brand", "品牌"], ["priceTwd", "價格（元）"], ["year", "年份（西元）"], ["mileageKm", "里程（公里）"], ["displacementCc", "排氣量（cc）"], ["color", "車色"]] as const;

function Editor({ v, act, instagram, igError }: { v: Listed; act: Act; instagram: boolean; igError?: string }) {
  const [facts, setFacts] = useState<Record<string, string>>(() => Object.fromEntries([...FIELDS.map(([k]) => k), "note" as const].map((k) => [k, v[k] === null ? "" : String(v[k])])));
  const [checked, setChecked] = useState(v.plateChecked);
  const [adding, setAdding] = useState("");
  const draft = v.status === "draft";
  const save = () => act({ id: v.id, facts }, "已儲存，官網同步更新。", "PATCH");

  return (
    <section className="jadmin-editor" aria-label="車輛內容">
      <div className="jadmin-head">
        <span className={`jadmin-status s-${draft ? "preview_ready" : v.status}`}>{STATUS_NAME[v.status]}</span>
        {(v.status === "published" || v.status === "sold") && <Link href={vehiclePath(v)} target="_blank">看官網這一頁 ↗</Link>}
        {v.igPermalink && <a href={v.igPermalink} target="_blank" rel="noopener noreferrer">IG 貼文 ↗</a>}
      </div>
      {igError && <p className="jadmin-problem">IG：{igError}</p>}
      {v.unresolved.length > 0 && <p className="jadmin-problem">看不懂這些數字：{v.unresolved.join("、")}。請填到正確的欄位。</p>}
      <div className="jadmin-photos">
        {v.photos.map((p, i) => (
          <figure key={p.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <a href={p.publicUrl} target="_blank" rel="noopener noreferrer"><img src={p.publicUrl} alt={`照片 ${i + 1}，開新分頁看大圖`} loading="lazy" /></a>
            <figcaption>
              {i === 0 ? "封面" : <button type="button" onClick={() => act({ action: "cover", id: v.id, photoId: p.id }, "已改封面。")}>當封面</button>}
              <button type="button" onClick={() => act({ action: "remove_photo", id: v.id, photoId: p.id }, "已移除照片。")}>移除</button>
            </figcaption>
          </figure>
        ))}
        {!v.photos.length && <p>還沒有照片。</p>}
      </div>
      {draft && (
        <label>
          加照片（可一次選多張，會自動縮小並移除定位）
          <input type="file" accept="image/*,.heic,.heif" multiple disabled={adding !== ""} onChange={async (e) => {
            const files = [...(e.target.files ?? [])];
            let added = 0;
            let refused = "";
            // One request per photo: Vercel refuses anything over 4.5 MB.
            for (const [i, file] of files.entries()) {
              setAdding(`上傳中 ${i + 1} / ${files.length}`);
              const small = await shrink(file);
              const { res, data } = typeof small === "string" ? { res: null, data: { error: small } } : await call("vehicles", "POST", { action: "photo", id: v.id, mimeType: small.type, dataBase64: await base64(small) });
              if (res?.ok) added++;
              else refused = data.error ?? "上傳失敗，請再試一次。";
            }
            await act({ id: v.id, facts }, `已加入 ${added} 張照片。${refused && `有 ${files.length - added} 張沒有成功：${refused}`}`, "PATCH");
          }} />
          {adding && <span role="status">{adding}</span>}
        </label>
      )}
      {FIELDS.filter(([k]) => k !== "mileageKm" || v.kind === "used").map(([k, label]) => (
        <label key={k}>{label}<input value={facts[k]} placeholder={["priceTwd", "year", "mileageKm"].includes(k) ? "空白會顯示「請洽門市」" : ""} onChange={(e) => setFacts({ ...facts, [k]: e.target.value })} /></label>
      ))}
      <label>備註<textarea rows={3} value={facts.note} onChange={(e) => setFacts({ ...facts, note: e.target.value })} /></label>
      {draft && <label className="jadmin-check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />已確認無車牌與人臉</label>}
      <div className="pills">
        <button type="button" onClick={save}>儲存修改</button>
        {draft && (
          <>
            <button type="button" className="primary" disabled={!checked || !v.photos.length || !facts.name.trim()} onClick={async () => {
              if (await save()) await act({ action: "publish", id: v.id, checked, seen: v.seen }, "已上架到官網。");
            }}>上架到官網</button>
            <button type="button" onClick={() => act({ action: "cancel", id: v.id }, "已取消草稿。")}>取消草稿</button>
          </>
        )}
        {v.status === "published" && <button type="button" onClick={() => act({ action: "sold", id: v.id }, "官網已改成已售出。")}>已售出</button>}
        {v.status === "published" && <button type="button" onClick={() => act({ action: "unlisted", id: v.id }, "已從官網下架。")}>下架</button>}
        {(v.status === "sold" || v.status === "unlisted") && <button type="button" onClick={() => act({ action: "published", id: v.id }, "已重新上架。")}>重新上架</button>}
        {v.status === "published" && instagram && v.igStatus !== "published" && <button type="button" onClick={() => act({ action: "instagram", id: v.id }, "")}>{v.igStatus === "failed" ? "再發一次 IG" : "發到 IG"}</button>}
      </div>
    </section>
  );
}
