"use client";
import { useState, useSyncExternalStore } from "react";
import type { Intent } from "./Trade";

const listen = (notify: () => void) => {
  window.addEventListener("rider-progress", notify);
  return () => window.removeEventListener("rider-progress", notify);
};
const fallback = new Map<string, number>();

// Only completion bits, local to the tab. Never store an ID or contact details.
export function RiderList({ steps, split, en, mode }: { steps: string[]; split: number; en: boolean; mode: Intent }) {
  const key = "hfd-trade-v1-" + mode;
  const mask = useSyncExternalStore(
    listen,
    () => {
      if (fallback.has(key)) return fallback.get(key)!;
      try {
        return Number(sessionStorage.getItem(key)) || 0;
      } catch {
        return 0;
      }
    },
    () => 0,
  );
  function update(next: number) {
    try {
      sessionStorage.setItem(key, String(next));
      fallback.delete(key);
    } catch {
      fallback.set(key, next);
    }
    window.dispatchEvent(new Event("rider-progress"));
  }
  const done = steps.filter((_, i) => mask & (1 << i)).length;
  const title = {
    buy: ["Before you pay", "付款前確認"],
    sell: ["Before you hand over the keys", "交車前確認"],
    new: ["Before you order", "訂車前確認"],
  }[mode];
  return (
    <section className="rider-steps">
      <div>
        <h2>{title[en ? 0 : 1]}</h2>
        <span aria-live="polite">
          {done} / {steps.length}
        </span>
      </div>
      <progress value={done} max={steps.length} aria-label={en ? "Checklist progress" : "清單進度"} />
      {steps.map((step, i) => (
        <div key={i}>
          {i === split && <h2>{en ? "At the motor vehicles office" : "到監理機關過戶"}</h2>}
          <label>
            <input type="checkbox" checked={!!(mask & (1 << i))} onChange={() => update(mask ^ (1 << i))} />
            <span>{step}</span>
          </label>
        </div>
      ))}
      <button type="button" disabled={!done} onClick={() => update(0)}>
        {en ? "Reset checklist" : "重設清單"}
      </button>
    </section>
  );
}

const notes = {
  buy: [
    "I’m looking for a used scooter. What’s available? Could you list the price, repairs needed, insurance and transfer costs separately?",
    "您好，我想買二手機車。請問有哪些現車？可以分開列出車價、需要整備的項目及費用、保險和過戶費嗎？",
  ],
  sell: [
    "I’d like to sell my scooter. Can you assess it or take it on consignment? What fees apply and how long would the transfer take?",
    "您好，我想賣機車。請問可以估價或寄售嗎？有哪些費用？完成過戶大約需要多久？",
  ],
  new: [
    "I’d like to buy a new scooter. Could you quote the total including registration and insurance, and confirm the delivery date?",
    "您好，我想買新機車。可以提供含領牌和保險的總價，並確認交車日期嗎？",
  ],
};
export function RiderNote({ mode, en }: { mode: Intent; en: boolean }) {
  const [result, setResult] = useState("");
  const [english, chinese] = notes[mode];
  return (
    <section className="rider-note" id="shop-note">
      <h2>{en ? "Show this at the shop" : "到店詢問小卡"}</h2>
      <p lang="en">{english}</p>
      <p lang="zh-Hant">{chinese}</p>
      <button
        type="button"
        className="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(chinese);
            setResult(en ? "Copied. Nothing sent." : "已複製，尚未送出。");
          } catch {
            setResult(
              en ? "Select the Chinese text to copy it, or show this screen." : "請選取中文自行複製，或出示此畫面。",
            );
          }
        }}
      >
        {en ? "Copy Chinese message" : "複製中文問句"}
      </button>
      <small role="status">
        {result || (en ? "Show or copy only. No message is sent." : "僅供出示或複製，不會自動送出。")}
      </small>
    </section>
  );
}
