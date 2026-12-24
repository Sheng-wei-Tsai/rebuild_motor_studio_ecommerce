"use client";

import { useEffect, useState } from "react";
import { call } from "./VehicleAdmin";

type Device = { id: string; name: string; createdAt: string; lastSeenAt: string };
type Status = { devices: Device[]; instagram: { ready: boolean; enabled: boolean; hasToken: boolean; username: string; expiresAt: string | null }; album: boolean };
const day = (iso: string) => new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", dateStyle: "medium" }).format(new Date(iso));

/** Phones that may post, and what is connected. */
export function Phones() {
  const [status, setStatus] = useState<Status | null>(null);
  const [link, setLink] = useState<{ link: string; code: string; minutes: number; qr: string } | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    void call("devices").then(({ res, data }) => (res.ok ? setStatus(data) : setProblem(data.error ?? "讀不到登入的手機。")));
  }, []);
  const ig = status?.instagram;
  return (
    <section className="panel" aria-label="手機發文" style={{ marginTop: 28 }}>
      <h2>手機發文</h2>
      <p>用手機掃 QR code 就能登入發文頁，每支手機登入一次。手機不見或離職，按「停用」馬上失效。</p>
      {problem && <p className="jadmin-problem" role="alert">{problem}</p>}
      <button type="button" className="primary" onClick={async () => {
        const { res, data } = await call("devices", "POST", { action: "link" });
        if (res.ok) setLink(data);
        else setProblem(data.error ?? "產生失敗");
      }}>讓一支手機登入</button>
      {link && (
        <div className="pills" role="status">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={link.qr} alt="登入用 QR code" width={220} height={220} />
          <p>用手機相機掃描，或在 {link.link.split("#")[0]} 輸入代碼：<br /><strong style={{ fontSize: 28 }}>{link.code.slice(0, 4)} {link.code.slice(4)}</strong><br />{link.minutes} 分鐘內有效，只能用一次。</p>
        </div>
      )}
      {status?.devices.map((d) => (
        <div key={d.id} className="history">
          <span><b>{d.name}</b>　{day(d.createdAt)} 登入，最近使用 {day(d.lastSeenAt)}</span>
          <button type="button" onClick={async () => {
            const { res, data } = await call("devices", "POST", { action: "revoke", id: d.id });
            if (res.ok) setStatus({ ...status, devices: data.devices });
          }}>停用</button>
        </div>
      ))}
      {status && (
        <p>
          Instagram：{ig!.ready ? `已連結${ig!.username ? ` @${ig!.username}` : ""}${ig!.expiresAt ? `，權杖到 ${day(ig!.expiresAt)}，會自動更新` : ""}` : ig!.hasToken ? "有權杖，但還沒開啟（INSTAGRAM_PUBLISH_ENABLED）" : "還沒有連結"}。
          共用資料夾：{status.album ? "已連結" : "還沒有連結"}。設定方式見 docs/line-journal-setup.md。
        </p>
      )}
    </section>
  );
}
