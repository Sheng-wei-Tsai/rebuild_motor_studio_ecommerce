"use client";

import { useEffect, useRef, useState } from "react";
import { adminFetch } from "@/components/admin/api";
import { bookingRef, brandName, serviceName, slotLabel, STATUS_LABELS } from "@/lib/booking";
import type { AdminBooking } from "@/lib/booking/store";
import { CorrectCustomer, CorrectVisit, type Correction } from "./Correct";

/** `held`: many fit, so only their number came back. */
type Found = { customers: AdminBooking[][]; count: number; more: boolean; held: boolean };

const post = (path: string, body: unknown, signal?: AbortSignal) =>
  adminFetch(`/api/admin/bookings/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });

/** The names one phone number has booked under, newest first. */
const names = (visits: AdminBooking[]) => [...new Set(visits.map((v) => v.name))];

type CustomerProps = { visits: AdminBooking[]; onErased: () => void; onCorrected: (phone: string) => void };

function Customer({ visits, onErased, onCorrected }: CustomerProps) {
  /** What is open under this customer: one thing at a time. A visit goes by its id. */
  const [task, setTask] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [{ id, phone }] = visits;
  const called = names(visits);
  const open = visits.filter((v) => ["pending", "confirmed", "reschedule_requested"].includes(v.status)).length;

  async function ask(path: "export" | "erase" | "correct", body: unknown) {
    setBusy(true);
    setProblem("");
    const res = await post(path, body).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    // "joins" is a question, and its form asks it.
    if (!res?.ok && data?.code !== "joins") setProblem(data?.error ?? "沒有完成，請再試一次。");
    return { ok: res?.ok ?? false, data: data ?? {} };
  }
  const send = async (path: "export" | "erase", body: unknown) => {
    const { ok, data } = await ask(path, body);
    return ok ? data : null;
  };
  const show = (next: string) => { setProblem(""); setTask(next); };
  const correcting = {
    busy,
    send: (body: object): Promise<Correction> => ask("correct", { id, visits: visits.length, ...body }),
    onDone: (to: string) => { setTask(""); onCorrected(to); },
    onBack: () => show(""),
  };
  async function save() {
    const file = await send("export", { id });
    if (!file) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff", file.text], { type: "text/plain;charset=utf-8" }));
    link.download = file.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  const alert = problem && <p className="jadmin-problem" role="alert">{problem}</p>;
  return (
    <li>
      <div className="bk-who">
        <h3>{called.join("、")}</h3>
        <a className="bk-tel" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>
      </div>
      {called.length > 1 && <p>同一支電話用過 {called.length} 個稱呼，可能不只一個人。</p>}
      <ol className="bk-visits">
        {visits.map((v) => (
          <li key={v.id}>
            <strong>{v.date.slice(0, 4)}/{slotLabel(v.date, v.time)}</strong>
            <span className="bk-tag">{STATUS_LABELS[v.status]}</span>
            <span>{serviceName(v.serviceId)} · {brandName(v.brandId)} {v.model}</span>
            {v.note && <span>備註：{v.note}</span>}
            <span className="bk-end">
              <small>編號 {bookingRef(v.id)}</small>
              {task !== v.id && <button type="button" disabled={busy} aria-label={`更正這筆 ${bookingRef(v.id)}`} onClick={() => show(v.id)}>更正這筆</button>}
            </span>
            {task === v.id && alert}
            {task === v.id && <CorrectVisit visit={v} {...correcting} />}
          </li>
        ))}
      </ol>
      {!visits.some((v) => v.id === task) && alert}
      {task === "customer" && <CorrectCustomer visits={visits} called={called} {...correcting} />}
      {task === "erase" && (
        <div className="bk-erase" role="group" aria-label="確認刪除">
          <p><strong>要刪除這支電話的全部 {visits.length} 筆紀錄嗎？</strong>稱呼、電話、車款、備註和客人的連結都會刪掉，無法復原。{open > 0 && `還沒結案的 ${open} 筆預約會一起取消。`}</p>
          <div className="pills">
            <button type="button" className="primary" disabled={busy} onClick={async () => { if (await send("erase", { id, visits: visits.length })) onErased(); }}>確定刪除 {visits.length} 筆</button>
            <button type="button" disabled={busy} onClick={() => show("")}>返回</button>
          </div>
        </div>
      )}
      {task !== "customer" && task !== "erase" && (
        <div className="pills">
          <button type="button" disabled={busy} onClick={() => show("customer")}>更正稱呼、電話</button>
          <button type="button" disabled={busy} onClick={save}>下載副本給客人</button>
          <button type="button" disabled={busy} onClick={() => show("erase")}>客人要求刪除</button>
        </div>
      )}
    </li>
  );
}

/** Finds a customer while typing: name, phone, bike or booking number, in any mix. */
export function CustomerSearch({ onChanged }: { onChanged: () => void }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [message, setMessage] = useState("");
  const [round, setRound] = useState(0);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!query.trim()) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await post("search", { q: query }, stop.signal);
        if (!res.ok) throw new Error();
        setFound(await res.json());
        setMessage("");
      } catch {
        if (stop.signal.aborted) return;
        setFound(null);
        setMessage("查不到資料庫，請再試一次。");
      }
    }, 200);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [query, round]);

  async function listAll() {
    const asked = query;
    const res = await post("search?all", { q: asked }).catch(() => null);
    // The box may have changed while the passkey was being checked.
    if (box.current?.value !== asked) return;
    if (res?.ok) setFound(await res.json());
    else if (res?.status !== 403) setMessage("查不到資料庫，請再試一次。");
  }

  /** Shows the customer as they are now: what was typed to find them may no longer fit. */
  function corrected(phone: string) {
    setQuery(phone.replace(/[^\d+#]/g, ""));
    setRound((n) => n + 1);
    box.current?.focus();
    onChanged();
  }

  const shown = query.trim() ? found : null;
  const status = () => {
    if (message) return message;
    if (!shown) return "電話打後三碼也可以。所有紀錄都查得到，不限最近。";
    if (shown.held) return `有 ${shown.count} 位${shown.more ? "以上" : ""}符合，多打幾個字就會列出來。`;
    if (shown.count === 0) return "沒有符合的客人。少打幾個字再試。";
    return shown.more ? `先列出最近的 ${shown.count} 位，多打幾個字可以縮小範圍。` : `找到 ${shown.count} 位`;
  };
  return (
    <section className="panel bk-search" aria-label="找客人">
      <h2>找客人</h2>
      <input ref={box} aria-label="稱呼、電話、車款或預約編號" type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} autoComplete="off" enterKeyHint="search" placeholder="稱呼、電話、車款或編號" />
      <p role="status" className="bk-count">
        {status()}
      </p>
      {shown?.held && !message && <div className="pills"><button type="button" onClick={listAll}>全部列出（要再確認是你本人）</button></div>}
      {shown && shown.customers.length > 0 && (
        <ul className="bk-list">
          {shown.customers.map((visits) => (
            <Customer key={visits[0].id} visits={visits} onCorrected={corrected} onErased={() => { setRound((n) => n + 1); box.current?.focus(); onChanged(); }} />
          ))}
        </ul>
      )}
    </section>
  );
}
