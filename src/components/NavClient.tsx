"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const items = [
  ["/", "首頁"], ["/services", "維修保養"], ["/cases", "職人案例"], ["/journal", "維修日誌"],
  ["/workshop", "維修現場"], ["/garage", "我的車庫"], ["/new", "新車"], ["/used-bikes", "二手車"], ["/shop", "配件"],
  ["/about", "關於我們"], ["/contact", "聯絡我們"],
];

export function NavClient() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <nav className="primary-nav" aria-label="Primary" onKeyDown={e => {
      if (e.key === "Escape") setOpen(false);
    }}>
      <div id="menu" className={open ? "menu expanded" : "menu"}>
        {items.map(([href, label]) => (
          <Link key={href} href={href} onClick={() => setOpen(false)}
            aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </div>
      <Link className="action" href="/booking" onClick={() => setOpen(false)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>
        </svg>預約進廠
      </Link>
      <button type="button" aria-controls="menu" aria-expanded={open} aria-label="選單" onClick={() => setOpen(!open)}>{open ? "×" : "☰"}</button>
    </nav>
  );
}
