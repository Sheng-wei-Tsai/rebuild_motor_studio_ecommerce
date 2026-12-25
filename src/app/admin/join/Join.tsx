"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { insideApp, joinWith, provePasskey } from "@/components/admin/passkey";
import { OutsideHelp } from "@/components/admin/SignIn";
import "@/components/admin/signin.css";

/** Adds this phone with a one-time code, then signs in with it. */
export function Join() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [scanned, setScanned] = useState(false);
  // No form before the page is awake: a tap too early would send it the old way and lose the scanned code.
  const [ready, setReady] = useState(false);
  const [app, setApp] = useState<ReturnType<typeof insideApp>>(null);
  const [joined, setJoined] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const inside = insideApp();
    // The code sits behind the #, which browsers never send. It leaves the address bar as
    // soon as it is read, except in LINE, where the link must take it to the real browser.
    const found = location.hash.slice(1);
    if (found && !inside) history.replaceState(null, "", location.pathname);
    // Read from the address bar and the browser (external systems).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setApp(inside);
    setCode(found);
    setScanned(Boolean(found));
    setReady(true);
  }, []);

  async function join(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    const result = await joinWith(code);
    setBusy(false);
    if (result.ok) return setJoined(result.person ?? "");
    if (result.already) return setJoined("");
    setProblem(result.problem);
  }
  async function signIn() {
    setBusy(true);
    setProblem("");
    const result = await provePasskey();
    if (result.ok) return router.push("/admin");
    setBusy(false);
    setProblem(result.problem);
  }

  return (
    <div className="hub container">
      <div className="stamp">SHOP DESK</div>
      <h1>加入這支手機</h1>
      <div className="signin">
        {!ready ? <p>讀取中…</p> : app ? <OutsideHelp app={app} /> : joined !== null ? (
          <>
            <p role="status" className="signin-done">{joined ? `好了，${joined}。這支手機加入了。` : "這支手機已經加入過了，直接登入就可以。"}</p>
            <button type="button" className="primary big" disabled={busy} onClick={signIn}>{busy ? "請看手機畫面…" : "現在登入"}</button>
          </>
        ) : (
          <form onSubmit={join}>
            {scanned ? <p>按下去，照手機的指示刷臉或按指紋。以後這支手機就用它登入，不用記密碼。</p> : (
              <label>
                輸入代碼
                <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={40} required />
              </label>
            )}
            <button className="primary big" disabled={busy}>{busy ? "請看手機畫面…" : "加入這支手機"}</button>
            {scanned ? null : <p>代碼有三種：已登入的人在「誰能登入」產生的、第一次設定時電腦上顯示的，或印出來收好的備用代碼。</p>}
          </form>
        )}
        {problem ? <p className="signin-problem" role="alert">{problem}</p> : null}
        {scanned && problem && joined === null ? <button type="button" className="plain" onClick={() => { setCode(""); setScanned(false); setProblem(""); }}>改用手動輸入</button> : null}
        {joined === null ? <Link href="/admin">已經加入過了？直接登入</Link> : null}
      </div>
    </div>
  );
}
