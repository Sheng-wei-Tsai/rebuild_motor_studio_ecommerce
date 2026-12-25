"use client";
import { usePathname } from "next/navigation";
import { isEnglish, englishPath, englishSections } from "@/lib/languages";
import Image from "next/image";
import { HoursTable } from "@/components/HoursTable";
import { SiteLink } from "@/components/SiteLink";
import { shopInfo } from "@/lib/data";
import { directionsUrl } from "@/lib/hours";

const links = [
  ["/trade", "買賣指南"], ["/careers", "技師招募"],
  ["/services", "服務項目"], ["/booking", "預約進廠"], ["/cases", "施工案例"], ["/journal", "維修日誌"],
  ["/guide", "保養指南"], ["/check", "車況快篩"], ["/used-bikes", "二手車"], ["/new", "新車"],
  ["/shop", "零件配件"], ["/about", "關於我們"], ["/contact#feedback", "意見回饋"],
];

export function Footer() {
  const en = isEnglish(usePathname());
  const items = en ? Object.entries(englishSections).map(([key, title]) => [englishPath(key), title]) : links;
  return (
    <footer className="site-footer">
      <div className="container">
        <Image className="footer-sign" src="/assets/sign.svg" alt="好發達 Haofada Motor Studio 招牌" width={444} height={372} />
        <div>
          <p lang="zh-Hant" className="footer-address">{shopInfo.nameCn}<br />{shopInfo.addressCn}</p>
          <p lang="en">{shopInfo.addressEn}</p>
          <p><a className="footer-phone" href={shopInfo.telHref}>{shopInfo.phone}</a></p>
          <HoursTable en={en} />
          <p><a className="text-link" href={directionsUrl} target="_blank" rel="noopener noreferrer">{en ? "Directions on Google Maps" : "用 Google 地圖導航"}</a></p>
        </div>
        <ul className="footer-links">
          {items.map(([href, label]) => <li key={href}><SiteLink href={href}>{label}</SiteLink></li>)}
        </ul>
      </div>
    </footer>
  );
}
