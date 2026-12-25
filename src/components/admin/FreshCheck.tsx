"use client";

import { useEffect, useRef, useState } from "react";
import { demoSignIn, setFreshAsk } from "./api";
import { provePasskey } from "./passkey";
import "./signin.css";

/** Asks for the passkey again before a protected action. One per page, in admin/layout.tsx. */
export function FreshCheck() {
  const box = useRef<HTMLDialogElement>(null);
  const answer = useRef<(ok: boolean) => void>(() => {});
  const [mode, setMode] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFreshAsk((next) => new Promise<boolean>((resolve) => {
      answer.current(false);
      answer.current = resolve;
      setMode(next);
      setProblem("");
      box.current?.showModal();
    }));
    return () => setFreshAsk(null);
  }, []);

  async function confirm() {
    setBusy(true);
    const problem = mode === "demo" ? ((await demoSignIn()) ? "" : "沒有確認成功，請再試一次。") : await provePasskey(true).then((r) => (r.ok ? "" : r.problem));
    setBusy(false);
    if (problem) return setProblem(problem);
    answer.current(true);
    box.current?.close();
  }

  return (
    <dialog ref={box} className="hub fresh" aria-labelledby="fresh-title" onClose={() => answer.current(false)}>
      <h2 id="fresh-title">確認是你本人</h2>
      <p>這個動作比較重要，請再刷一次臉或按一次指紋。</p>
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
      {/* A button, not an automatic prompt: Safari wants a tap before each passkey. */}
      <button type="button" className="primary big" disabled={busy} onClick={confirm}>{busy ? "確認中…" : "確認"}</button>
      <button type="button" className="plain" onClick={() => box.current?.close()}>取消</button>
    </dialog>
  );
}
