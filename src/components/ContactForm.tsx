"use client";

import { useState } from "react";
import { shopInfo } from "@/lib/data";

export function ContactForm() {
  const [note, setNote] = useState("");
  return (
    <div className="card grid" style={{ padding: "1.5rem" }}>
      <h2>電話諮詢備忘</h2>
      <p>內容只在此頁顯示，不會傳給門市。請勿填入姓名、電話或車牌。</p>
      <label className="field">想問師傅的問題
        <textarea value={note} onChange={e => setNote(e.target.value)} autoComplete="off" placeholder="車型、遇到的問題、發生的時間" />
      </label>
      <button type="button" className="button button-ghost" onClick={() => setNote("")}>清除備忘</button>
      <a className="button button-red" href={shopInfo.telHref}>電話諮詢 {shopInfo.phone}</a>
    </div>
  );
}
