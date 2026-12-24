"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { shopInfo } from "@/lib/data";

const quickReplies = [
  { id: "book", label: "預約進廠", reply: "請先在預約頁整理車型與時間，再致電門市確認。" },
  { id: "price", label: "詢問價格", reply: "請提供車型、年份與想做的服務，我們會依現況報價。" },
  { id: "used", label: "看二手車", reply: "目前庫存請洽門市，可先告訴我們想找的車款與預算。" },
  { id: "location", label: "店家位置", reply: "台北市士林區天母東路8巷99號。" },
  { id: "hours", label: "營業時間", reply: "週一至週五 09:30-20:00，週六 09:30-17:00，週日公休。" },
  { id: "human", label: "真人客服", reply: "請在營業時間致電 (02) 2873-5552，由門市人員回覆。" },
];

type Message = {
  from: "bot" | "user";
  text: string;
};

export function LineWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { from: "bot", text: "歡迎光臨好發達車業，請問需要什麼服務？" },
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, open]);

  const sendQuickReply = (label: string, reply: string) => {
    setMessages((current) => [
      ...current,
      { from: "user", text: label },
      { from: "bot", text: reply },
    ]);
  };

  if (pathname==="/line" || pathname==="/orders" || pathname.startsWith("/admin") || pathname === "/garage" || pathname === "/workshop" || pathname === "/booking" || pathname === "/contact") return null;

  if (!open) {
    return (
      <button className="line-launcher" type="button" onClick={() => setOpen(true)} aria-label="開啟常見問題">
        詢問
      </button>
    );
  }

  return (
    <section className="line-dialog" role="dialog" aria-label="常見問題">
      <div className="line-dialog-header">
        <strong style={{ flex: 1 }}>常見問題</strong>
        <button type="button" onClick={() => setOpen(false)} aria-label="關閉常見問題" style={{ background: "transparent", border: 0, color: "white", cursor: "pointer", fontSize: "1.4rem" }}>
          ×
        </button>
      </div>
      <div className="line-messages" ref={scrollRef}>
        {messages.map((message, index) => (
          <div key={`${message.text}-${index}`} className={message.from === "user" ? "message message-user" : "message"}>
            {message.text}
          </div>
        ))}
      </div>
      <div className="quick-replies">
        <a href={shopInfo.telHref}>致電門市</a>
        <Link href="/check" onClick={() => setOpen(false)}>車況快篩</Link>
        <Link href="/guide" onClick={() => setOpen(false)}>保養指南</Link>
        {quickReplies.map((reply) => (
          <button key={reply.id} type="button" onClick={() => sendQuickReply(reply.label, reply.reply)}>
            {reply.label}
          </button>
        ))}
      </div>
    </section>
  );
}
