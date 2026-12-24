"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readFields, SlotPicker } from "@/components/BookingForm";
import { STATUS_LABELS, slotLabel, type BookingDay, type BookingStatus } from "@/lib/booking";
import type { LinkBooking } from "@/lib/booking/http";
import { shopInfo } from "@/lib/data";

type View = { booking: LinkBooking; canChange: boolean; days: BookingDay[] };
type State = { is: "loading" | "missing" | "offline" } | ({ is: "ready" } & View);

const HINTS: Record<BookingStatus, string> = {
  pending: "門市還沒確認這個時段，請先不要直接前來。確認後這裡會更新，我們不會另外傳簡訊。",
  confirmed: "門市已確認，請依時段到店。實際工項與費用由現場確認。",
  reschedule_requested: "門市無法安排原本的時段，請改選其他時段，或直接致電。",
  cancelled: "這筆預約已取消。需要時歡迎重新預約。",
  completed: "這次服務已完成，謝謝您。",
  no_show: "這筆預約已結束。需要時請重新預約或致電。",
};
const PROBLEMS: Record<string, string> = {
  slot_full: "這個時段剛被約滿，請改選其他時段。",
  same_slot: "這就是原本的時段，請改選其他時段。",
  slot_closed: "這個時段不開放，請改選其他時段。",
  stale: "這筆預約剛剛有變動，已更新成最新內容，請確認後再操作。",
  closed: "這筆預約目前不能線上更改，請致電門市。",
  phone_only: "目前暫停線上改期，請致電門市。",
  too_many: "操作次數過多，請稍後再試，或直接致電。",
};

async function call(token: string, body: Record<string, unknown>) {
  try {
    const response = await fetch("/api/booking/manage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, ...body }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    return (await response.json()) as { ok: boolean; error?: string } & Partial<View>;
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

export function BookingStatusPanel() {
  const [state, setState] = useState<State>({ is: "loading" });
  const [mode, setMode] = useState<"" | "move" | "cancel">("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const fields = useRef<HTMLFieldSetElement>(null);

  const load = useCallback(async () => {
    const token = location.hash.slice(1);
    const data = token ? await call(token, { action: "view" }) : { ok: false, error: "not_found" };
    if (token !== location.hash.slice(1)) return; // another link was opened meanwhile
    if (data.ok) setState({ is: "ready", ...(data as View) });
    else setState({ is: data.error === "not_found" ? "missing" : "offline" });
  }, []);

  useEffect(() => {
    const visible = () => void (document.visibilityState === "visible" && load());
    const changed = () => {
      setState({ is: "loading" });
      setMode("");
      setProblem("");
      void load();
    };
    // Initial load from the booking API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    window.addEventListener("hashchange", changed);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("hashchange", changed);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [load]);

  async function change(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setProblem("");
    const data = await call(location.hash.slice(1), body);
    await load();
    setBusy(false);
    if (data.ok) setMode("");
    else setProblem(PROBLEMS[data.error ?? ""] ?? "沒有收到系統確認，請看上方狀態是否已更新，或直接致電。");
  }

  const phone = <a className="button button-ghost" href={shopInfo.telHref}>致電 {shopInfo.phone}</a>;
  const refresh = <button className="button button-ghost" type="button" disabled={busy} onClick={load}>重新整理狀態</button>;
  const card = { padding: "1.5rem", minWidth: 0 };

  if (state.is === "loading") return <p role="status">讀取中…</p>;
  if (state.is !== "ready")
    return (
      <div className="card grid" style={card}>
        <p role="status" style={{ margin: 0 }}>
          {state.is === "missing" ? "這條連結無效或已過期。請確認網址完整，或致電門市查詢。" : "暫時讀不到預約狀態，您的預約沒有因此改變。請稍後再試，或致電門市。"}
        </p>
        <div className="grid grid-2">{state.is === "offline" && refresh}{phone}</div>
      </div>
    );

  const { booking, canChange, days } = state;
  return (
    <div className="card grid" style={card}>
      <div role="status">
        <h2 style={{ margin: 0 }}>{STATUS_LABELS[booking.status]}</h2>
        {"ref" in booking && (
          <p style={{ margin: "0.6rem 0 0" }}>
            <strong>{slotLabel(booking.date, booking.time)}</strong> · {booking.service} · {booking.brand} · 編號 {booking.ref}
          </p>
        )}
      </div>
      <p style={{ margin: 0 }}>{HINTS[booking.status]}</p>
      {problem && <p className="error" role="alert" style={{ margin: 0 }}>{problem}</p>}

      {canChange && "ref" in booking && mode === "" && (
        <div className="grid grid-2">
          {days.length > 0 && <button className="button" type="button" onClick={() => { setMode("move"); setProblem(""); }}>改期</button>}
          <button className="button button-ghost" type="button" onClick={() => { setMode("cancel"); setProblem(""); }}>取消預約</button>
        </div>
      )}
      {canChange && days.length === 0 && <p style={{ margin: 0 }}>目前無法線上改期，請致電門市。</p>}

      {canChange && "ref" in booking && mode === "move" && days.length > 0 && (
        <fieldset ref={fields} className="grid" style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }} aria-label="改期">
          <SlotPicker days={days} firstDate={(days.find((d) => d.isoDate >= booking.date) ?? days[0]).isoDate} />
          <p style={{ margin: 0 }}>送出後會改成新時段並等門市重新確認，原時段不保留。</p>
          <div className="grid grid-2">
            <button className="button button-red" type="button" disabled={busy} onClick={() => {
              const values = readFields(fields.current);
              if (values) void change({ action: "reschedule", rev: booking.rev, date: values.get("date"), time: values.get("time") });
            }}>送出新時段</button>
            <button className="button button-ghost" type="button" disabled={busy} onClick={() => setMode("")}>返回</button>
          </div>
        </fieldset>
      )}
      {canChange && mode === "cancel" && (
        <div className="grid" role="group" aria-label="確認取消">
          <p style={{ margin: 0 }}>取消後無法復原，時段會釋出給其他客人。</p>
          <div className="grid grid-2">
            <button className="button button-red" type="button" disabled={busy} onClick={() => change({ action: "cancel" })}>確定取消</button>
            <button className="button button-ghost" type="button" disabled={busy} onClick={() => setMode("")}>保留預約</button>
          </div>
        </div>
      )}
      <div className="grid grid-2">{refresh}{phone}</div>
    </div>
  );
}
