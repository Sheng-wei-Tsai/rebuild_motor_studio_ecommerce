"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { forgetCatalog } from "@/lib/parts-search/kept";
import { demoSignIn } from "./api";
import { insideApp, outsideLink, provePasskey } from "./passkey";
import "./signin.css";

type State = { mode: string; signedIn?: boolean; error?: string; open?: string };

/** The one sign-in for every owner page. It finds out by itself what is possible here. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void | Promise<void> }) {
  const [state, setState] = useState<State>({ mode: "loading" });
  const [app, setApp] = useState<ReturnType<typeof insideApp>>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/session", { cache: "no-store" }).catch(() => null);
    setApp(insideApp());
    setState(res?.ok ? await res.json() : { mode: "offline" });
  }, []);
  useEffect(() => {
    // Asks the server (external system) what kind of sign-in runs here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  useEffect(() => void forgetCatalog(), []); // signed out, run out or turned off: the parts catalogue leaves this phone

  async function signIn() {
    setBusy(true);
    setProblem("");
    const result = state.mode === "demo" ? { ok: await demoSignIn(), problem: "登入失敗，請再試一次。" } : await provePasskey();
    if (result.ok) await onSignedIn();
    else setProblem("problem" in result ? result.problem : "");
    setBusy(false);
  }

  if (state.mode === "loading") return <p role="status">讀取中…</p>;
  if (state.mode === "offline" || state.error === "storage")
    return (
      <div className="signin">
        <p>現在連不上後台，請稍後再試。</p>
        <button type="button" className="big" onClick={load}>再試一次</button>
      </div>
    );
  if (state.error === "wrong_address" && state.open)
    return (
      <div className="signin">
        <p>後台只在正式網址登入。</p>
        <a className="big" href={`${state.open}/admin`}>打開 {new URL(state.open).host}</a>
      </div>
    );
  if (state.mode !== "demo" && state.mode !== "passkey") return <div className="signin"><p>後台還沒有啟用。</p></div>;
  if (state.mode === "passkey" && app) return <div className="signin"><OutsideHelp app={app} /></div>;
  return (
    <div className="signin">
      <button type="button" className="primary big" disabled={busy} onClick={signIn}>{busy ? "請看手機畫面…" : state.mode === "demo" ? "以示範模式登入" : "刷臉或按指紋登入"}</button>
      {problem ? <p className="signin-problem" role="alert">{problem}</p> : null}
      {state.mode === "demo" ? <p>這是開發用的示範模式，正式網站沒有這個按鈕。</p> : <Link href="/admin/join">第一次用這支手機？用代碼加入</Link>}
    </div>
  );
}

/** Inside LINE and other apps there is no Face ID or fingerprint sign-in. */
export function OutsideHelp({ app }: { app: "line" | "other" }) {
  return app === "line" ? (
    <>
      <p>LINE 裡面不能刷臉或按指紋登入，要用手機的瀏覽器。</p>
      <a className="primary big" href={outsideLink()}>用瀏覽器打開</a>
      <p>沒有反應的話：按右上角的選單，選「用預設瀏覽器開啟」。</p>
    </>
  ) : (
    <p>這裡不能刷臉或按指紋登入。請用 Safari（iPhone）或 Chrome（Android）打開這一頁。</p>
  );
}
