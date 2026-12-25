"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SignIn } from "@/components/admin/SignIn";
import { signOut } from "@/components/admin/api";
import type { QuoteBikes } from "@/app/api/admin/quote/route";
import type { QuoteBike } from "@/lib/quote";
import { QuoteDesk } from "./QuoteDesk";
import "../journal/journal-admin.css";
import "./quote.css";

type Load = { state: "loading" | "error" | "login" } | { state: "ready"; mode: string; bikes: QuoteBike[] };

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
      if (res.status === 503 || res.status === 401) return setLoad({ state: "login" });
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

  async function signedIn() {
    if (expired) {
      setExpired(false);
      setSignIns((n) => n + 1);
    } else await refresh();
  }
  async function logout() {
    const ok = await signOut();
    setProblem(ok ? "" : "登出失敗，請再試一次。");
    if (ok) await refresh();
  }
  const trouble = problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null;

  if (load.state === "ready") return (
    <QuoteDesk bikes={load.bikes} signIns={signIns} onExpired={() => setExpired(true)} logout={logout}>
      {expired ? (
        <section className="qx-expired jadmin-login" aria-label="重新登入">
          <h2>登入已過期</h2>
          <p>估價還在，登入後可以繼續。</p>
          {trouble}
          <SignIn onSignedIn={signedIn} />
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
      {load.state === "error" ? <><p className="jadmin-problem">讀取失敗。</p><button type="button" onClick={refresh}>再試一次</button></> : null}
      {load.state === "login" ? <SignIn onSignedIn={signedIn} /> : null}
      {load.state === "loading" ? null : <p><Link href="/admin">回店主工作台</Link></p>}
    </div>
  );
}
