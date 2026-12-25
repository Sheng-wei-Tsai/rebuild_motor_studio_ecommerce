"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SiteLink } from "@/components/SiteLink";

const main = [
  ["/services", "服務項目"], ["/cases", "施工案例"], ["/journal", "維修日誌"], ["/guide", "保養指南"], ["/contact", "怎麼來"],
];
const more = [
  ["/check", "車況快篩", "從症狀找可能的原因"], ["/care", "保養行事曆", "存進手機，時間到提醒你"], ["/used-bikes", "二手車", "收購、寄售與老偉士"], ["/new", "新車", "三陽、光陽、山葉"],
  ["/shop", "零件配件", "機油、煞車、輪胎"], ["/about", "關於我們", "2002 年學藝至今"],
];

export function NavClient() {
  const pathname = usePathname();
  // One flag: the whole menu on phones, the "更多" list on wide screens.
  // Undefined until first used, so the closing motion only follows a real opening.
  const [used, setOpen] = useState<boolean>();
  const open = used === true;
  const nav = useRef<HTMLElement>(null);
  const close = () => setOpen(o => o === undefined ? o : false);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!nav.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const link = ([href, label, note]: string[]) => (
    <SiteLink key={href} href={href} onClick={close}
      aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}>
      {label}{note && <small>{note}</small>}
    </SiteLink>
  );

  return (
    <nav ref={nav} className="site-nav" aria-label="Primary" onKeyDown={e => {
      if (e.key !== "Escape" || !open) return;
      close();
      Array.from(nav.current?.querySelectorAll<HTMLElement>("[aria-expanded]") ?? []).find(b => b.offsetParent)?.focus();
    }}>
      <div id="menu" className="nav-links nav-sheet" data-open={used}>
        <div className="nav-main">{main.map(link)}</div>
        <div className="nav-group">
          <button className="nav-more-toggle" type="button" aria-controls="more" aria-expanded={open} onClick={() => setOpen(!open)}>更多</button>
          <div id="more" className="nav-more" data-open={used}>{more.map(link)}</div>
        </div>
      </div>
      <SiteLink className="nav-book" href="/booking" onClick={close}>預約進廠</SiteLink>
      <button className="nav-toggle" type="button" aria-controls="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "關閉" : "選單"}
      </button>
    </nav>
  );
}
