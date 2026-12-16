"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useDemoDesk } from "@/components/useDemoDesk";

const tiles = [
  [
    "我的工單",
    "ORDERS",
    "/orders",
    "M17 10H9v32h30V10h-8M18 6h12v8H18zM16 23l3 3 5-6m4 4h5M16 33h17",
  ],
  [
    "預約進廠",
    "BOOKING",
    "/booking",
    "M6 10h36v31H6zM6 19h36M15 6v8m18-8v8M17 29l5 5 10-10",
  ],
  [
    "維修現場",
    "LIVE",
    "/workshop",
    "M4 37h40M8 36V17L24 6l16 11v19M15 35V21h18v14M15 26h18m-18 5h18",
  ],
  [
    "我的車庫",
    "GARAGE",
    "/garage",
    "M17 34a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM43 34a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM11 34l7-14 7 14H11M25 34l7-16 5 16M13 18h8M28 10h3l2 8h6",
  ],
  [
    "服務項目",
    "SERVICE",
    "/services",
    "M27 14a10 10 0 0 1 12-8l-7 7 4 4 7-7a11 11 0 0 1-14 13L13 40a5 5 0 0 1-7-7L23 17zM11 35l2-2",
  ],
  [
    "聯絡門市",
    "CONTACT",
    "/contact",
    "M39 20c0 11-15 23-15 23S9 31 9 20a15 15 0 0 1 30 0ZM30 20a6 6 0 1 1-12 0 6 6 0 1 1 12 0Z",
  ],
];
export default function LineMenu() {
  const [show, setShow] = useState(true);
  const { data, send, busy, error } = useDemoDesk();
  const linked = data?.member.linked;
  const alerts = data?.book.orderAlerts;
  return (
    <div className="hub container linepage">
      <section>
        <div className="stamp">LINE　/　模擬官方帳號</div>
        <h1>車主服務選單</h1>
        <p>點選圖示查看服務。此處只模擬聊天室，不會連線到 LINE 或傳送訊息。</p>
        <div className="panel">
          <h2>工單提醒</h2>
          <p>
            報價、追加、施工與取車通知會出現在示範聊天室。換油提醒請到車庫另外設定。
          </p>
          {error && <p role="alert">{error}</p>}
          {!data ? (
            <button
              className="primary"
              disabled={busy}
              onClick={() => send({ action: "login" })}
            >
              使用模擬帳號登入
            </button>
          ) : !linked ? (
            <button
              className="green"
              disabled={busy}
              onClick={() => send({ action: "bind" })}
            >
              模擬綁定 LINE
            </button>
          ) : (
            <div className="hubbar">
              <button
                className={alerts ? "" : "green"}
                disabled={busy}
                onClick={() => send({ action: "orderAlerts", enable: !alerts })}
              >
                {alerts ? "關閉工單提醒" : "開啟工單提醒"}
              </button>
              <button
                disabled={busy}
                onClick={() => send({ action: "unbind" })}
              >
                解除綁定
              </button>
            </div>
          )}
          <div className="pills">
            <Link href="/admin/orders">切換店主演示 ↗</Link>
            <Link href="/garage">管理車庫 ↗</Link>
          </div>
        </div>
      </section>
      <section className="phone">
        <header>
          <Image
            src="/assets/original-logo.png"
            width={42}
            height={35}
            alt=""
          />
          好發達車業 <span>預覽</span>
        </header>
        <div className="conversation" aria-live="polite">
          {data?.book.alerts.length ? (
            data.book.alerts.slice(0, 8).map((msg, i) => (
              <p key={i}>
                {msg.text}
                <br />
                <Link href={"/orders#" + msg.orderId}>查看工單 →</Link>
              </p>
            ))
          ) : (
            <p>
              您好，歡迎來到好發達車業！
              <br />
              下方選單可以查詢工單、預約保養，也能先看看店裡忙不忙。
            </p>
          )}
        </div>
        {show && (
          <nav className="richgrid" aria-label="LINE 圖文選單">
            {tiles.map(([title, en, href, d], i) => (
              <Link key={title} href={href} aria-label={title}>
                <i aria-hidden>0{i + 1}</i>
                <svg
                  viewBox="0 0 48 48"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d={d} />
                </svg>
                <strong>{title}</strong>
                <span>{en}</span>
              </Link>
            ))}
          </nav>
        )}
        <button
          className="toggle"
          aria-expanded={show}
          onClick={() => setShow(!show)}
        >
          車主服務　{show ? "⌄" : "⌃"}
        </button>
      </section>
    </div>
  );
}
