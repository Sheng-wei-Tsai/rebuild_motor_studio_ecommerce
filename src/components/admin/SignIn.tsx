"use client";

import { useCallback, useEffect, useState } from "react";
import { sessionCall } from "./api";
import "./signin.css";

type State = { mode: "loading" | "offline" } | { mode: string; signedIn: boolean; error?: string; open?: string };

/** The one sign-in for every owner page. It finds out by itself what is possible here. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void | Promise<void> }) {
  const [state, setState] = useState<State>({ mode: "loading" });
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/session", { cache: "no-store" }).catch(() => null);
    setState(res?.ok ? await res.json() : { mode: "offline" });
  }, []);
  useEffect(() => {
    // Asks the server (external system) what kind of sign-in runs here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function demo() {
    const { ok } = await sessionCall({ action: "demo" });
    if (!ok) return setProblem("登入失敗，請再試一次。");
    setProblem("");
    await onSignedIn();
  }

  if (state.mode === "loading") return <p role="status">讀取中…</p>;
  const error = "error" in state ? state.error : "";
  return (
    <div className="signin">
      {state.mode === "offline" || error === "storage" ? (
        <>
          <p className="jadmin-problem">現在連不上後台，請稍後再試。</p>
          <button type="button" onClick={load}>再試一次</button>
        </>
      ) : state.mode === "demo" ? (
        <>
          <p>這是開發用的示範模式，正式網站沒有這個按鈕。</p>
          <button type="button" className="primary" onClick={demo}>以示範模式登入</button>
        </>
      ) : error === "wrong_address" && "open" in state && state.open ? (
        <p className="jadmin-problem">這個網址不能登入後台。請改開 <a href={`${state.open}/admin`}>{new URL(state.open).host}/admin</a></p>
      ) : (
        <p className="jadmin-problem">後台還沒有啟用。</p>
      )}
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
    </div>
  );
}
