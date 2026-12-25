"use client";

import { useEffect, useRef, useState } from "react";
import { demoSignIn, setFreshAsk, type Asked } from "./api";
import { provePasskey, signWithPasskey } from "./passkey";
import "./signin.css";

/** Asks for the passkey before a protected action. One per page, in admin/layout.tsx. */
export function FreshCheck() {
  const box = useRef<HTMLDialogElement>(null);
  const reply = useRef<(answer: unknown) => void>(() => {});
  const [asked, setAsked] = useState<Asked>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFreshAsk((next) => new Promise((resolve) => {
      reply.current(null);
      reply.current = resolve;
      setAsked(next);
      setProblem("");
      box.current?.showModal();
    }));
    return () => setFreshAsk(null);
  }, []);

  async function prove(): Promise<{ answer: unknown } | { problem: string }> {
    if (asked.options) return signWithPasskey(asked.options);
    if (asked.mode === "demo") return (await demoSignIn()) ? { answer: true } : { problem: "沒有確認成功，請再試一次。" };
    const result = await provePasskey(true);
    return result.ok ? { answer: true } : result;
  }
  async function confirm() {
    setBusy(true);
    const result = await prove();
    setBusy(false);
    if ("problem" in result) return setProblem(result.problem);
    reply.current(result.answer);
    box.current?.close();
  }

  return (
    <dialog ref={box} className="hub fresh" aria-labelledby="fresh-title" onClose={() => reply.current(null)}>
      <h2 id="fresh-title">確認是你本人</h2>
      <p>{asked.options ? "這會改變誰能登入後台。請刷臉、按指紋或輸入手機密碼，只算這一次。" : "這個動作比較重要，請再刷一次臉、按一次指紋，或輸入手機密碼。"}</p>
      {problem ? <p className="jadmin-problem" role="alert">{problem}</p> : null}
      {/* A button, not an automatic prompt: Safari wants a tap before each passkey. */}
      <button type="button" className="primary big" disabled={busy} onClick={confirm}>{busy ? "確認中…" : "確認"}</button>
      <button type="button" className="plain" onClick={() => box.current?.close()}>取消</button>
    </dialog>
  );
}
