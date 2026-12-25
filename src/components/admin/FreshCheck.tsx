"use client";

import { useEffect, useRef, useState } from "react";
import { sessionCall, setFreshAsk } from "./api";
import "./signin.css";

/** Asks 「是你本人嗎」 before a protected action. One per page, in admin/layout.tsx. */
export function FreshCheck() {
  const box = useRef<HTMLDialogElement>(null);
  const answer = useRef<(ok: boolean) => void>(() => {});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFreshAsk(() => new Promise<boolean>((resolve) => {
      answer.current(false);
      answer.current = resolve;
      setProblem("");
      box.current?.showModal();
    }));
    return () => setFreshAsk(null);
  }, []);

  async function confirm() {
    setBusy(true);
    const { ok } = await sessionCall({ action: "demo" });
    setBusy(false);
    if (!ok) return setProblem("沒有確認成功，請再試一次。");
    answer.current(true);
    box.current?.close();
  }

  return (
    <dialog ref={box} className="hub fresh" aria-labelledby="fresh-title" onClose={() => answer.current(false)}>
      <h2 id="fresh-title">確認是你本人</h2>
      <p>這個動作比較重要，請再確認一次。</p>
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
      <div className="pills">
        <button type="button" className="primary" disabled={busy} onClick={confirm}>確認</button>
        <button type="button" onClick={() => box.current?.close()}>取消</button>
      </div>
    </dialog>
  );
}
