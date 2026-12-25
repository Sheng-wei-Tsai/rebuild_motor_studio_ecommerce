"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SiteLink } from "@/components/SiteLink";

import { alternatePath, isEnglish } from "@/lib/languages";

const enMain = [
  ["/en/services", "Services"], ["/en/cases", "Our work"], ["/en/guide", "Guides"],
  ["/en/contact", "Visit us"], ["/en/careers", "Careers"],
];
const enMore = [
  ["/en/check", "Describe a problem"], ["/en/care", "Reminders"], ["/en/used-bikes", "Used scooters"],
  ["/en/new", "New scooters"], ["/en/shop", "Parts"], ["/en/about", "About us"], ["/en/journal", "Journal"],
];
const main = [
  ["/services", "服務項目"], ["/cases", "施工案例"], ["/journal", "維修日誌"], ["/guide", "保養指南"], ["/contact", "怎麼來"],
];
const more = [
  ["/careers", "技師招募", "加入天母好發達"],
  ["/check", "車況快篩", "從症狀找可能的原因"], ["/care", "保養行事曆", "存進手機，時間到提醒你"], ["/used-bikes", "二手車", "收購、寄售與老偉士"], ["/new", "新車", "三陽、光陽、山葉"],
  ["/shop", "零件配件", "機油、煞車、輪胎"], ["/about", "關於我們", "2002 年學藝至今"],
];

export function NavClient() {
  const pathname = usePathname();
  const en = isEnglish(pathname);
  const alternate = alternatePath(pathname);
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
        <div className="nav-main">{(en ? enMain : main).map(link)}</div>
        <div className="nav-group">
          <button className="nav-more-toggle" type="button" aria-controls="more" aria-expanded={open} onClick={() => setOpen(!open)}>{en ? "More" : "更多"}</button>
          <div id="more" className="nav-more" data-open={used}>{(en ? enMore : more).map(link)}</div>
        </div>
      </div>
      {alternate && <SiteLink className="locale-link" href={alternate} hrefLang={en ? "zh-Hant" : "en"}
        lang={en ? "zh-Hant" : "en"} onClick={close}>{en ? "中文" : "English"}</SiteLink>}
      <SiteLink className="nav-book" href={en ? "/en/booking" : "/booking"} onClick={close}>{en ? "Plan a visit" : "預約進廠"}</SiteLink>
      <button className="nav-toggle" type="button" aria-controls="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {en ? (open ? "Close" : "Menu") : (open ? "關閉" : "選單")}
      </button>
    </nav>
  );
}
