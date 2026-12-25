"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { bookingRef, brandName, serviceName, slotLabel, STATUS_LABELS } from "@/lib/booking";
import type { AdminBooking, BookingWeek, OwnerAction } from "@/lib/booking/store";
import { CustomerSearch } from "./CustomerSearch";
import "../journal/journal-admin.css";
import "./bookings-admin.css";

type Mode = "token" | "demo" | "unavailable";
type Data = { mode: Mode; intakeOpen: boolean; lineReady: boolean; bookings: AdminBooking[]; week: BookingWeek };
type Load = { state: "loading" | "error" | "storage" | "unavailable" } | { state: "login"; mode: Mode } | { state: "ready"; data: Data };
type Act = (b: AdminBooking, action: OwnerAction | "notify") => void;

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });

const BUTTONS: Partial<Record<AdminBooking["status"], [OwnerAction, string][]>> = {
  pending: [["confirm", "確認"], ["request_reschedule", "需改期"], ["cancel", "取消"]],
  confirmed: [["complete", "已到店完成"], ["no_show", "未到店"], ["request_reschedule", "需改期"], ["cancel", "取消"]],
  reschedule_requested: [["cancel", "取消"]],
};
const FAILURES: Record<string, string> = {
  stale: "客人剛改過這筆預約，沒有套用變更。已載入最新內容，請再確認一次。",
  closed: "這筆預約的狀態已不同，沒有套用變更。已載入最新內容。",
  not_found: "找不到這筆預約，可能已刪除。",
};

function Card({ b, busy, act }: { b: AdminBooking; busy: boolean; act: Act }) {
  // These end or undo a customer's booking, so they take a second tap.
  const [asking, setAsking] = useState<OwnerAction | null>(null);
  const buttons = BUTTONS[b.status] ?? [];
  const label = buttons.find(([action]) => action === asking)?.[1];
  return (
    <li className={b.notified ? undefined : "alert"} aria-label={`預約 ${bookingRef(b.id)}`}>
      <h3>{slotLabel(b.date, b.time)}</h3>
      <span className="bk-tag">{b.status === "pending" ? "待確認" : b.status === "reschedule_requested" ? "等客人改期" : STATUS_LABELS[b.status]}</span>
      {b.notified ? null : <span className="bk-tag warn">LINE 未通知</span>}
      {b.rev > 1 && b.status === "pending" ? <span className="bk-tag">客人改過時段</span> : null}
      <p>{serviceName(b.serviceId)} · {brandName(b.brandId)} · {b.model}</p>
      {b.note ? <p>備註：{b.note}</p> : null}
      <p>{b.name} <a className="bk-tel" href={`tel:${b.phone.replace(/[^\d+]/g, "")}`}>{b.phone}</a></p>
      <small>編號 {bookingRef(b.id)} · 送出 {new Date(b.createdAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "short", timeStyle: "short" })}</small>
      <div className="pills">
        {label && asking ? (
          <>
            <button type="button" className="primary" disabled={busy} onClick={() => { act(b, asking); setAsking(null); }}>確定「{label}」</button>
            <button type="button" onClick={() => setAsking(null)}>返回</button>
          </>
        ) : (
          buttons.map(([action, text]) => (
            <button key={action} type="button" disabled={busy} className={action === "confirm" ? "primary" : undefined}
              onClick={() => (action === "confirm" ? act(b, action) : setAsking(action))}>{text}</button>
          ))
        )}
        {b.notified ? null : (
          <>
            <button type="button" disabled={busy} onClick={() => act(b, "notify")}>補送 LINE 通知</button>
            <button type="button" disabled={busy} onClick={() => act(b, "ack")}>我知道了</button>
          </>
        )}
      </div>
    </li>
  );
}

export function BookingsAdmin() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/bookings", { cache: "no-store" });
      const data = await res.json();
      if (res.status === 503) return setLoad({ state: "unavailable" });
      if (res.status === 401) return setLoad({ state: "login", mode: data.mode });
      if (res.status === 502) return setLoad({ state: "storage" });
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

  // Same session as /admin/journal.
  async function session(body: Record<string, unknown>) {
    const res = await post("/api/admin/journal", body).catch(() => null);
    setProblem(res?.ok ? "" : body.action === "login" ? "登入失敗，請確認權杖。" : "登出失敗，請再試一次。");
    if (res?.ok) await refresh();
  }

  const act: Act = async (b, action) => {
    setBusy(true);
    setProblem("");
    try {
      const res = await post("/api/admin/bookings", { id: b.id, rev: b.rev, action });
      const data = await res.json();
      if (!res.ok) setProblem(FAILURES[data.error] ?? "操作沒有完成，請再試一次。");
      else if (action === "notify" && !data.notified) setProblem("LINE 還是沒有送出，請檢查權杖與店主 userId。預約仍保留在這裡。");
    } catch {
      setProblem("操作沒有完成，請再試一次。");
    }
    await refresh();
    setBusy(false);
  };

  if (load.state === "ready") {
    const { bookings, week, mode, intakeOpen, lineReady } = load.data;
    const closed = (b: AdminBooking) => ["cancelled", "completed", "no_show"].includes(b.status);
    const todo = (b: AdminBooking) => b.status === "pending" || (closed(b) && !b.notified);
    const groups: [string, AdminBooking[]][] = [
      ["待處理", bookings.filter(todo)],
      ["已確認", bookings.filter((b) => b.status === "confirmed")],
      ["等客人改期", bookings.filter((b) => b.status === "reschedule_requested")],
      ["最近 30 天結案", bookings.filter((b) => closed(b) && !todo(b))],
    ];
    return (
      <div className="hub container bk">
        <div className="stamp">BOOKING DESK　/　{mode === "demo" ? "示範模式" : "店主"}</div>
        <div className="hubbar">
          <h1>預約管理</h1>
          <div className="pills">
            <Link className="action" href="/admin">← 店主工作台</Link>
            <button type="button" disabled={busy} onClick={refresh}>重新整理</button>
            <button type="button" onClick={() => session({ action: "logout" })}>登出</button>
          </div>
        </div>
        {intakeOpen ? null : <p className="jadmin-problem">線上收件目前關閉，前台只提供電話預約。開啟條件見 docs/service-privacy.md。</p>}
        {lineReady ? null : <p className="jadmin-problem">LINE 推播尚未設定，新預約只會出現在這一頁，請主動查看。</p>}
        {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
        <dl className="bk-week" aria-label="近 7 天">
          <div><dt>近 7 天收到</dt><dd>{week.received}</dd></div>
          <div><dt>門市確認</dt><dd>{week.confirmed}</dd></div>
          <div><dt>實際到店</dt><dd>{week.completed}</dd></div>
        </dl>
        <CustomerSearch onChanged={refresh} />
        {groups.map(([title, items]) => (
          <section className="panel" key={title} aria-label={title}>
            <h2>{title}（{items.length}）</h2>
            {items.length > 0 ? (
              <ul className="bk-list">{items.map((b) => <Card key={`${b.id}-${b.rev}-${b.status}`} b={b} busy={busy} act={act} />)}</ul>
            ) : <p>目前沒有。</p>}
          </section>
        ))}
        <p>「需改期」不會自動通知客人，客人打開連結才會看到，請順手撥個電話。</p>
      </div>
    );
  }

  return (
    <div className="hub container jadmin-login">
      <div className="stamp">BOOKING DESK　/　店主登入</div>
      <h1>預約管理</h1>
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
      {load.state === "loading" ? <p>讀取中…</p> : null}
      {load.state === "unavailable" ? <p className="jadmin-problem">後台尚未設定登入權杖，無法使用。請先設定 JOURNAL_ADMIN_TOKEN。</p> : null}
      {load.state === "storage" ? <p className="jadmin-problem">讀不到預約資料。請確認 Supabase 已恢復並套用 005 與 010 的預約資料表。</p> : null}
      {load.state === "error" ? <p className="jadmin-problem">讀取失敗。</p> : null}
      {load.state === "error" || load.state === "storage" ? <button type="button" onClick={refresh}>再試一次</button> : null}
      {load.state === "login" && load.mode === "demo" ? (
        <button type="button" className="primary" onClick={() => session({ action: "login", demo: true })}>以示範模式登入</button>
      ) : null}
      {load.state === "login" && load.mode === "token" ? (
        <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          void session({ action: "login", token: new FormData(e.currentTarget).get("token") });
        }}>
          <label>店主權杖<input name="token" type="password" autoComplete="current-password" required /></label>
          <button className="primary">登入</button>
        </form>
      ) : null}
    </div>
  );
}
