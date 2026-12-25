"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SignIn } from "@/components/admin/SignIn";
import { signOut } from "@/components/admin/api";
import { askCatalog, forgetCatalog } from "@/lib/parts-search/kept";
import { openCatalog, type Catalog } from "@/lib/parts-search/search";
import { QuoteDesk } from "./QuoteDesk";
import "../journal/journal-admin.css";
import "../parts-search.css";
import "./quote.css";

type Load = "loading" | "error" | "login" | "ready";
/** Searching asks nothing of the server, so while the page is used it asks this often whether it still may. */
const ASK_AGAIN_MS = 60_000;

export function QuoteAdmin() {
  const [load, setLoad] = useState<Load>("loading");
  const [problem, setProblem] = useState("");
  // Searched here in the browser. Gone when signed out: null also while a quote waits for a new sign-in.
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const version = useRef<string | null>(null);
  const asked = useRef(0);

  /** `quiet` checks again behind an open quote, which stays open whatever the answer is. */
  const refresh = useCallback(async (quiet = false) => {
    asked.current = Date.now();
    try {
      const { state, tag, read } = await askCatalog();
      if (state === "closed") {
        version.current = null;
        setCatalog(null);
      }
      if (state !== "ok") return quiet ? undefined : setLoad(state === "closed" ? "login" : "error");
      if (quiet && tag && tag === version.current) return;
      const data = await read();
      version.current = tag;
      setCatalog(openCatalog(data.catalog));
      setLoad("ready");
    } catch {
      if (!quiet) setLoad("error");
    }
  }, []);

  useEffect(() => {
    // Initial load from the owner API (external system), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  // Signed out in another tab, run out, or turned off from another phone: found out when the page is
  // looked at again or used. No timer: it would keep an unattended page signed in.
  const open = catalog !== null;
  useEffect(() => {
    if (!open) return;
    const look = () => { if (document.visibilityState === "visible") void refresh(true); };
    const use = () => { if (Date.now() - asked.current > ASK_AGAIN_MS) void refresh(true); };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pageshow", look);
    document.addEventListener("input", use);
    document.addEventListener("click", use);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pageshow", look);
      document.removeEventListener("input", use);
      document.removeEventListener("click", use);
    };
  }, [open, refresh]);

  async function logout() {
    const ok = await signOut();
    setProblem(ok ? "" : "登出失敗，請再試一次。");
    if (!ok) return;
    await forgetCatalog();
    await refresh();
  }
  const trouble = problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null;

  if (load === "ready") return (
    <QuoteDesk catalog={catalog} onChoose={() => void refresh(true)} logout={logout}>
      {catalog ? trouble : (
        <section className="qx-expired jadmin-login" aria-label="重新登入">
          <h2>登入已過期</h2>
          <p>估價還在，登入後可以繼續。</p>
          {trouble}
          {/* Signing in again behind an open quote must never close it. */}
          <SignIn onSignedIn={() => refresh(true)} />
        </section>
      )}
    </QuoteDesk>
  );

  return (
    <div className="hub container jadmin-login">
      <div className="stamp">QUOTE DESK　/　店主登入</div>
      <h1>現場估價</h1>
      {trouble}
      {load === "loading" ? <p>讀取中…</p> : null}
      {load === "error" ? <><p className="jadmin-problem">讀取失敗。</p><button type="button" onClick={() => refresh()}>再試一次</button></> : null}
      {load === "login" ? <SignIn onSignedIn={() => refresh()} /> : null}
      {load === "loading" ? null : <p><Link href="/admin">回店主工作台</Link></p>}
    </div>
  );
}
