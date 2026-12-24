import Image from "next/image";
import Link from "next/link";
import { HoursTable } from "@/components/HoursTable";
import { shopInfo } from "@/lib/data";
import { directionsUrl } from "@/lib/hours";

const links = [
  ["/services", "服務項目"], ["/booking", "預約進廠"], ["/cases", "施工案例"], ["/journal", "維修日誌"],
  ["/guide", "保養指南"], ["/check", "車況快篩"], ["/used-bikes", "二手車"], ["/new", "新車"],
  ["/shop", "零件配件"], ["/about", "關於我們"],
];

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <Image className="footer-sign" src="/assets/sign.png" alt="好發達 Haofada Motor Studio 招牌" width={444} height={372} sizes="148px" />
        <div>
          <h2>{shopInfo.nameCn}</h2>
          <p>{shopInfo.addressCn}</p>
          <p lang="en">{shopInfo.addressEn}</p>
          <p><a className="footer-phone" href={shopInfo.telHref}>{shopInfo.phone}</a></p>
          <HoursTable />
          <p><a className="text-link" href={directionsUrl} target="_blank" rel="noopener noreferrer">用 Google 地圖導航</a></p>
        </div>
        <ul className="footer-links">
          {links.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}
        </ul>
      </div>
    </footer>
  );
}
