"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { QuoteCatalog } from "@/app/api/admin/quote/route";
import { openCatalog, type Catalog } from "@/lib/parts-search/search";
import { QuoteDesk } from "./QuoteDesk";
import "../journal/journal-admin.css";
import "../parts-search.css";
import "./quote.css";

type Load = { state: "loading" | "error" | "unavailable" } | { state: "login"; mode: string } | { state: "ready"; mode: string };

export function QuoteAdmin() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [problem, setProblem] = useState("");
  // Searched here in the browser. Gone when signed out: null also while a quote waits for a new sign-in.
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const version = useRef<string | null>(null);

  /** Asks the server every time. The browser sends the hash it has, and an unchanged catalogue is not sent again. */
  const refresh = useCallback(async (quiet = false) => {
    try {
      const res = await fetch("/api/admin/quote");
      if (res.status === 401 || res.status === 503) {
        version.current = null;
        setCatalog(null);
      }
      // `quiet` checks again behind an open quote, which stays open whatever the answer is.
      if (res.status === 503) return quiet ? undefined : setLoad({ state: "unavailable" });
      if (!res.ok && res.status !== 401) return quiet ? undefined : setLoad({ state: "error" });
      const tag = res.headers.get("etag");
      if (quiet && res.ok && tag && tag === version.current) return;
      const data = await res.json();
      if (res.status === 401) return quiet ? undefined : setLoad({ state: "login", mode: data.mode });
      version.current = tag;
      setCatalog(openCatalog((data as QuoteCatalog).catalog));
      setLoad({ state: "ready", mode: data.mode });
    } catch {
      if (!quiet) setLoad({ state: "error" });
    }
  }, []);

  useEffect(() => {
    // Initial load from the owner API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  // Signed out in another tab, or back after a day: find out when the page is looked at again.
  const ready = load.state === "ready";
  useEffect(() => {
    if (!ready) return;
    const look = () => { if (document.visibilityState === "visible") void refresh(true); };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pageshow", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pageshow", look);
    };
  }, [ready, refresh]);

  // Same session as /admin/journal.
  async function session(body: Record<string, unknown>) {
    const res = await fetch("/api/admin/journal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" }).catch(() => null);
    setProblem(res?.ok ? "" : body.action === "login" ? "登入失敗，請確認權杖。" : "登出失敗，請再試一次。");
    if (!res?.ok) return;
    // Signing in again behind an open quote must never close it.
    await refresh(ready && body.action === "login");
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
    <QuoteDesk catalog={catalog} onChoose={() => void refresh(true)} logout={() => session({ action: "logout" })}>
      {catalog ? trouble : (
        <section className="qx-expired jadmin-login" aria-label="重新登入">
          <h2>登入已過期</h2>
          <p>估價還在，登入後可以繼續。</p>
          {trouble}
          {signIn(load.mode)}
        </section>
      )}
    </QuoteDesk>
  );

  return (
    <div className="hub container jadmin-login">
      <div className="stamp">QUOTE DESK　/　店主登入</div>
      <h1>現場估價</h1>
      {trouble}
      {load.state === "loading" ? <p>讀取中…</p> : null}
      {load.state === "unavailable" ? <p className="jadmin-problem">後台尚未設定登入權杖，無法使用。請先設定 JOURNAL_ADMIN_TOKEN。</p> : null}
      {load.state === "error" ? <><p className="jadmin-problem">讀取失敗。</p><button type="button" onClick={() => refresh()}>再試一次</button></> : null}
      {load.state === "login" ? signIn(load.mode) : null}
      {load.state === "loading" ? null : <p><Link href="/admin">回店主工作台</Link></p>}
    </div>
  );
}
