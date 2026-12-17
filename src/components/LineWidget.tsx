"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const quickReplies = [
  { id: "book", label: "預約進廠", reply: "請先在預約頁整理車型與時間，再致電門市確認。" },
  { id: "price", label: "詢問價格", reply: "請提供車型、年份與想做的服務，我們會依現況報價。" },
  { id: "used", label: "看二手車", reply: "二手車頁面為展示資料，實際庫存請洽門市。" },
  { id: "location", label: "店家位置", reply: "台北市士林區天母東路8巷99號。" },
  { id: "hours", label: "營業時間", reply: "週一至週五 09:30-20:00，週六 09:30-17:00，週日公休。" },
  { id: "human", label: "真人客服", reply: "LINE 尚未開通，請致電門市洽詢。" },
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
      <button className="line-launcher" type="button" onClick={() => setOpen(true)} aria-label="開啟 LINE 客服">
        LINE
      </button>
    );
  }

  return (
    <section className="line-dialog" role="dialog" aria-label="LINE 客服">
      <div className="line-dialog-header">
        <strong style={{ flex: 1 }}>常見問題 · LINE 尚未連線</strong>
        <button type="button" onClick={() => setOpen(false)} aria-label="關閉 LINE 客服" style={{ background: "transparent", border: 0, color: "white", cursor: "pointer", fontSize: "1.4rem" }}>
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
        <Link href="/line" onClick={()=>setOpen(false)}>LINE 圖文選單</Link>
        <Link href="/garage" onClick={()=>setOpen(false)}>我的車庫</Link>
        <Link href="/workshop" onClick={()=>setOpen(false)}>候時查詢</Link>
        {quickReplies.map((reply) => (
          <button key={reply.id} type="button" onClick={() => sendQuickReply(reply.label, reply.reply)}>
            {reply.label}
          </button>
        ))}
      </div>
    </section>
  );
}
