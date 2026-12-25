"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { QuoteBikes } from "@/app/api/admin/quote/route";
import type { QuoteBike } from "@/lib/quote";
import { QuoteDesk } from "./QuoteDesk";
import "../journal/journal-admin.css";
import "./quote.css";

type Load = { state: "loading" | "error" | "unavailable" } | { state: "login"; mode: string } | { state: "ready"; mode: string; bikes: QuoteBike[] };

export function QuoteAdmin() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [problem, setProblem] = useState("");
  // The sign-in ran out while a quote was open: ask again without closing the quote.
  const [expired, setExpired] = useState(false);
  const [signIns, setSignIns] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/quote", { cache: "no-store" });
      const data = await res.json();
      if (res.status === 503) return setLoad({ state: "unavailable" });
      if (res.status === 401) return setLoad({ state: "login", mode: data.mode });
      setLoad(res.ok ? { state: "ready", mode: data.mode, bikes: (data as QuoteBikes).bikes } : { state: "error" });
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
    const res = await fetch("/api/admin/journal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
    setProblem(res?.ok ? "" : body.action === "login" ? "登入失敗，請確認權杖。" : "登出失敗，請再試一次。");
    if (!res?.ok) return;
    if (expired) {
      setExpired(false);
      setSignIns((n) => n + 1);
    } else await refresh();
  }

  const signIn = (mode: string) => mode === "demo" ? (
    <button type="button" className="primary" onClick={() => session({ action: "login", demo: true })}>以示範模式登入</button>
  ) : (
    <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      void session({ action: "login", token: String(new FormData(e.currentTarget).get("token") ?? "") });
    }}>
      <label>店主權杖<input name="token" type="password" autoComplete="current-password" required /></label>
      <button type="submit" className="primary">登入</button>
    </form>
  );
  const trouble = problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null;

  if (load.state === "ready") return (
    <QuoteDesk bikes={load.bikes} signIns={signIns} onExpired={() => setExpired(true)} logout={() => session({ action: "logout" })}>
      {expired ? (
        <section className="qx-expired jadmin-login" aria-label="重新登入">
          <h2>登入已過期</h2>
          <p>估價還在，登入後可以繼續。</p>
          {trouble}
          {signIn(load.mode)}
        </section>
      ) : trouble}
    </QuoteDesk>
  );

  return (
    <div className="hub container jadmin-login">
      <div className="stamp">QUOTE DESK　/　店主登入</div>
      <h1>現場估價</h1>
      {trouble}
      {load.state === "loading" ? <p>讀取中…</p> : null}
      {load.state === "unavailable" ? <p className="jadmin-problem">後台尚未設定登入權杖，無法使用。請先設定 JOURNAL_ADMIN_TOKEN。</p> : null}
      {load.state === "error" ? <><p className="jadmin-problem">讀取失敗。</p><button type="button" onClick={refresh}>再試一次</button></> : null}
      {load.state === "login" ? signIn(load.mode) : null}
      {load.state === "loading" ? null : <p><Link href="/admin">回店主工作台</Link></p>}
    </div>
  );
}
