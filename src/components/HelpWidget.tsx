"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { shopInfo } from "@/lib/data";

const questions = [
  { id: "hours", label: "營業時間", reply: "週一至週五 09:30–20:00，週六 09:30–17:00，週日公休。" },
  { id: "book", label: "怎麼預約", reply: "請先在預約頁整理車型與時間，再致電門市確認。" },
  { id: "price", label: "怎麼報價", reply: "請告訴我們車型、年份與想做的服務，依現場車況報價。" },
  { id: "used", label: "有哪些二手車", reply: "目前庫存請洽門市，可先告訴我們想找的車款與預算。" },
  { id: "location", label: "店在哪裡", reply: "台北市士林區天母東路8巷99號。" },
];
const HIDDEN = ["/line", "/orders", "/garage", "/workshop", "/booking", "/contact"];

export function HelpWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState("");
  const launcher = useRef<HTMLButtonElement>(null);

  if (pathname === "/en" || pathname.startsWith("/en/") || HIDDEN.includes(pathname) || pathname.startsWith("/admin")) return null;

  const close = () => {
    setOpen(false);
    launcher.current?.focus({ preventScroll: true });
  };
  return (
    <>
    <button ref={launcher} className="ask-launcher" type="button" onClick={() => setOpen(true)} aria-label="開啟常見問題" aria-expanded={open}>
      有問題？<span>看常見問題</span>
    </button>
    {open && <section className="ask-panel enamel" role="dialog" aria-label="常見問題" onKeyDown={(e) => e.key === "Escape" && close()}>
      <header>
        <strong>常見問題</strong>
        <button type="button" onClick={close} aria-label="關閉常見問題" autoFocus>關閉</button>
      </header>
      <ul>
        {questions.map(({ id, label, reply }) => (
          <li key={id}>
            <button type="button" aria-expanded={shown === id} aria-controls={`ask-${id}`} onClick={() => setShown(shown === id ? "" : id)}>{label}</button>
            <p id={`ask-${id}`} hidden={shown !== id}>{reply}</p>
          </li>
        ))}
      </ul>
      <div className="ask-links">
        <a href={shopInfo.telHref}>致電門市</a>
        <Link href="/check" onClick={close}>車況快篩</Link>
        <Link href="/guide" onClick={close}>保養指南</Link>
      </div>
    </section>}
    </>
  );
}
