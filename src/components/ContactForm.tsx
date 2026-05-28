"use client";

import { FormEvent, useState } from "react";

export function ContactForm() {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    setError("");
    const formData = new FormData(event.currentTarget);
    const payload = {
      name: String(formData.get("name") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      message: String(formData.get("message") ?? ""),
    };

    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json() as { ok: boolean; error?: string };
    if (!result.ok) {
      setError(result.error ?? "表單送出失敗");
      return;
    }
    setStatus("訊息已收到。正式上線前需要接 email 或 LINE push 通知。");
    event.currentTarget.reset();
  }

  return (
    <form className="card grid" onSubmit={handleSubmit} style={{ padding: "1rem" }}>
      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="contact-name">姓名</label>
          <input id="contact-name" name="name" autoComplete="name" required />
        </div>
        <div className="field">
          <label htmlFor="contact-phone">電話</label>
          <input id="contact-phone" name="phone" autoComplete="tel" required />
        </div>
      </div>
      <div className="field">
        <label htmlFor="contact-message">訊息</label>
        <textarea id="contact-message" name="message" required />
      </div>
      <button className="button button-red" type="submit">送出訊息</button>
      {error && <div className="error">{error}</div>}
      {status && <div className="status" role="status">{status}</div>}
    </form>
  );
}
